import path from 'node:path';
import { glob } from 'tinyglobby';

export interface GlobImportOptions {
  base: string;
  query?: Record<string, string | undefined>;
  import?: string;
  eager?: boolean;
}

export interface CodeGenOptions {
  target: 'default' | 'vite';
  outDir: string;
  /**
   * add .js extension to imports
   */
  jsExtension: boolean;
  globCache: Map<string, Promise<string[]>>;
}

export type CodeGen = ReturnType<typeof createCodegen>;

/**
 * Code generator (one instance per file)
 */
export function createCodegen({
  target = 'default',
  outDir = '',
  jsExtension = false,
  globCache = new Map(),
}: Partial<CodeGenOptions>) {
  const banner: string[] = ['// @ts-nocheck'];

  if (target === 'vite') {
    banner.push('/// <reference types="vite/client" />');
  }

  return {
    options: {
      target,
      outDir,
    } as CodeGenOptions,
    lines: [] as string[],
    /** eager imports of each glob, in call order */
    imports: [] as string[][],
    addImport(statement: string) {
      this.lines.unshift(statement);
    },
    async pushAsync(insert: Promise<string | undefined>[]) {
      for (const line of await Promise.all(insert)) {
        if (line === undefined) continue;

        this.lines.push(line);
      }
    },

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
          base: normalizeViteGlobPath(path.relative(outDir, base)),
          query: query ? stringifyQuery(query) || undefined : undefined,
          ...rest,
        },
        null,
        2,
      )})`;
    },
    async generateNodeGlobImport(
      patterns: string | string[],
      { base, eager = false, query = {}, import: importName }: GlobImportOptions,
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
        const fullPath = path.join(base, item);
        const importPath = this.formatImportPath(fullPath) + search;
        if (eager) {
          const name = `__fd_glob_${id}_${i}`;
          imports.push(
            importName
              ? `import { ${importName} as ${name} } from ${JSON.stringify(importPath)}`
              : `import * as ${name} from ${JSON.stringify(importPath)}`,
          );

          code += `${JSON.stringify(item)}: ${name}, `;
        } else {
          let line = `${JSON.stringify(item)}: () => import(${JSON.stringify(importPath)})`;
          if (importName) {
            line += `.then(mod => mod.${importName})`;
          }

          code += `${line}, `;
        }
      }

      code += '}';
      return code;
    },
    formatImportPath(file: string) {
      const ext = path.extname(file);
      let filename: string;

      if (ext === '.ts') {
        filename = file.substring(0, file.length - ext.length);
        if (jsExtension) filename += '.js';
      } else {
        filename = file;
      }

      const relative = path.relative(outDir, filename);
      const importPath = slash(relative);
      // across Windows drives, `path.relative()` returns an absolute path
      if (path.isAbsolute(relative) || importPath.startsWith('../')) return importPath;
      return `./${importPath}`;
    },
    toString() {
      return [...banner, ...this.imports.flat(), ...this.lines].join('\n');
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

export function ident(code: string, tab: number = 1) {
  return code
    .split('\n')
    .map((v) => '  '.repeat(tab) + v)
    .join('\n');
}
