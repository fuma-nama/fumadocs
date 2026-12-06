import path from 'node:path';
import { glob } from 'tinyglobby';

export interface GlobImportOptions {
  base: string;
  query?: Record<string, string | undefined>;
  eager?: boolean;
}

/**
 * Generate the glob imports of a module (one instance per module), as `import.meta.glob()` on Vite, or as imports of the
 * matched files for other bundlers
 *
 * @param dir - the directory of the module
 */
export function createCodegen({ target, dir }: { target: 'default' | 'vite'; dir: string }) {
  const globCache = new Map<string, Promise<string[]>>();

  return {
    /** eager imports of each glob, in call order */
    imports: [] as string[][],

    async generateGlobImport(
      patterns: string | string[],
      options: GlobImportOptions,
    ): Promise<string> {
      if (target === 'vite') {
        return this.generateViteGlobImport(patterns, options);
      }

      return this.generateNodeGlobImport(patterns, options);
    },

    generateViteGlobImport(
      patterns: string | string[],
      { base, query, ...rest }: GlobImportOptions,
    ): string {
      patterns = (typeof patterns === 'string' ? [patterns] : patterns).map(normalizeViteGlobPath);

      return `import.meta.glob(${JSON.stringify(patterns)}, ${JSON.stringify(
        {
          base: normalizeViteGlobPath(path.relative(dir, base)),
          query: query ? stringifyQuery(query) || undefined : undefined,
          ...rest,
        },
        null,
        2,
      )})`;
    },
    async generateNodeGlobImport(
      patterns: string | string[],
      { base, eager = false, query = {} }: GlobImportOptions,
    ): Promise<string> {
      const cacheKey = JSON.stringify({ patterns, base });
      let files = globCache.get(cacheKey);
      if (!files) {
        // sort the results so the generated code (and therefore `getPages()`) is
        // deterministic between builds, instead of relying on the underlying glob
        // implementation's unspecified traversal order.
        files = glob(patterns, {
          cwd: base,
        }).then((result) => result.sort());
        globCache.set(cacheKey, files);
      }

      // taken before awaiting, so the output doesn't depend on which glob settles first
      const imports: string[] = [];
      const id = this.imports.push(imports) - 1;
      const search = stringifyQuery(query);
      let code: string = '{';
      for (const [i, item] of (await files).entries()) {
        const importPath = this.formatImportPath(path.join(base, item)) + search;
        if (eager) {
          const name = `__fd_glob_${id}_${i}`;
          imports.push(`import * as ${name} from ${JSON.stringify(importPath)}`);
          code += `${JSON.stringify(item)}: ${name}, `;
        } else {
          code += `${JSON.stringify(item)}: () => import(${JSON.stringify(importPath)}), `;
        }
      }

      code += '}';
      return code;
    },
    formatImportPath(file: string) {
      const relative = path.relative(dir, file);
      const importPath = slash(relative);
      // across Windows drives, `path.relative()` returns an absolute path
      if (path.isAbsolute(relative) || importPath.startsWith('../')) return importPath;
      return `./${importPath}`;
    },
  };
}

/**
 * Serialize a query object into a `?`-prefixed, percent-encoded string.
 */
function stringifyQuery(query: GlobImportOptions['query'] = {}): string {
  const searchParams = new URLSearchParams();

  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined) searchParams.set(k, v);
  }

  // Rolldown's Vite transform reads the extension of an id before its query, like `ts%23docs` of
  // `meta.ts?macro_id=source.ts%23docs`, so dots in values are encoded too
  return searchParams.size > 0 ? `?${searchParams.toString().replaceAll('.', '%2E')}` : '';
}

/**
 * convert into POSIX & relative file paths, such that Vite can accept it.
 */
function normalizeViteGlobPath(file: string): string {
  if (file.startsWith('!')) return `!${normalizeViteGlobPath(file.slice(1))}`;
  file = slash(file);
  if (file.startsWith('./')) return file;
  if (file.startsWith('/')) return `.${file}`;

  return `./${file}`;
}

export function slash(path: string): string {
  const isExtendedLengthPath = path.startsWith('\\\\?\\');

  if (isExtendedLengthPath) {
    return path;
  }

  return path.replaceAll('\\', '/');
}
