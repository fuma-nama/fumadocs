import { frontmatter } from 'fumadocs-core/content/md/frontmatter';
import type { Loader, LoaderOutput } from '@/loaders/adapter';
import { z } from 'zod';
import type { DocCollectionItem } from '@/macro/eval';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import type { ConfigLoader } from '@/loaders/config';
import { isDynamicPath } from 'fumadocs-core/source';
import {
  compileCode,
  frontmatterCode,
  frontmatterValue,
  mtime,
  stamp,
  valueCode,
} from '@/loaders/mdx/code';
import { resolveLastModified } from '@/loaders/mdx/last-modified';
import { slash } from '@/utils/codegen';

const querySchema = z.looseObject({
  only: z.literal(['frontmatter', 'all']).default('all'),
  macro_id: z.string().optional(),
});

const cacheEntry = z.object({
  code: z.string(),
  map: z.any().optional(),
  hash: z.string().optional(),
});

type CacheEntry = z.infer<typeof cacheEntry>;

/** the run of a file for its source */
interface Compiled {
  value: string;
  /** its output, with the modification times of the files it read */
  result: Promise<{ out: LoaderOutput | null; deps: [string, number][] }>;
}

export function createMdxLoader({ getCore }: ConfigLoader): Loader {
  const uncached: Loader = {
    async load({ getSource, development: isDevelopment, query, compiler, filePath, importsOnly }) {
      const core = await getCore();
      const value = await getSource();
      const matter = frontmatter(value);
      const { only, macro_id: macroId } = querySchema.parse(query);

      let after: (() => Promise<void>) | undefined;
      const { experimentalBuildCache = false } = core.getConfig();
      if (!isDevelopment && !importsOnly && experimentalBuildCache && only === 'all') {
        const cacheDir = experimentalBuildCache;
        // macro ids contain path separators, keep the key a valid file name
        const scope = (macroId ?? 'global').replace(/[^a-zA-Z0-9_-]/g, '_');
        const cacheKey = `${scope}_${generateCacheHash(filePath)}`;

        const cached = await fs
          .readFile(path.join(cacheDir, cacheKey), 'utf-8')
          .then((content) => cacheEntry.parse(JSON.parse(content)))
          .catch(() => null);

        if (cached && cached.hash === generateCacheHash(value)) return cached;
        after = async () => {
          await fs.mkdir(cacheDir, { recursive: true });
          await fs.writeFile(
            path.join(cacheDir, cacheKey),
            JSON.stringify({
              ...out,
              hash: generateCacheHash(value),
            } satisfies CacheEntry),
          );
        };
      }

      let docCollection: DocCollectionItem | undefined;
      if (core.macro && macroId !== undefined) {
        const resolved = await core.macro.resolve(macroId);
        for (const input of resolved.inputs) compiler.addDependency(input);
        docCollection = resolved.collection;
      }

      // ensure the line number is correct in errors
      const source = '\n'.repeat(countLines(matter.matter)) + matter.content;
      const code = await frontmatterCode(core, docCollection, { filePath, source, isDevelopment });
      // a dynamic file reads the params of its pages at runtime
      const members =
        code &&
        (docCollection && isDynamicPath(slash(path.relative(docCollection.dir, filePath)))
          ? `_frontmatterCode: ${code.fn}`
          : `...(${code.fn})()`);
      const yaml = matter.data as Record<string, unknown>;
      // its own export, the schema of the collection doesn't declare it
      const lastModified = await resolveLastModified(docCollection, filePath);
      const lastModifiedExport = lastModified
        ? `\nexport const lastModified = ${valueCode(lastModified)};`
        : '';

      if (only === 'frontmatter') {
        // the head of a lazy page: its data before loading
        const head = `export const frontmatter = ${frontmatterValue(yaml, members)};${lastModifiedExport}`;
        return { code: code ? compileCode(code.imports + head, 'tsx') : head };
      }

      const { buildMDX } = await import('@/loaders/mdx/build');
      const compiled = await buildMDX(core, docCollection, {
        isDevelopment,
        source: code ? code.content : source,
        filePath,
        frontmatter: yaml,
        frontmatterCode: members,
        importsOnly,
        _compiler: compiler,
      });

      const out: LoaderOutput = {
        code: compiled.code + lastModifiedExport,
        moduleType: 'js',
        map: compiled.map,
      };

      await after?.();
      return out;
    },
  };

  return {
    async load(input) {
      const { cache } = await getCore();
      const value = await input.getSource();
      // the environments of a bundler, like the client and the server of Vite, load a file with the same input
      const key = `mdx:${input.filePath}:${JSON.stringify(input.query)}:${input.development}:${input.importsOnly}`;
      let compiled = cache.get(key) as Compiled | undefined;
      const prev =
        compiled?.value === value ? await compiled.result.catch(() => undefined) : undefined;
      if (!prev || prev.deps.some(([file, time]) => mtime(file) !== time)) {
        const latest = cache.get(key) as Compiled | undefined;
        // they can load it at the same time too, and share the first new run
        if (latest !== compiled && latest?.value === value) {
          compiled = latest;
        } else {
          // saving a page recompiles it, like for inputs that plugins don't report
          const deps = new Set<string>([input.filePath]);
          const started = Date.now();
          compiled = {
            value,
            result: Promise.resolve(
              uncached.load({
                ...input,
                getSource: () => value,
                compiler: {
                  // as it reads them, for a run that fails
                  addDependency(file) {
                    deps.add(file);
                    input.compiler.addDependency(file);
                  },
                },
              }),
            ).then((out) => ({ out, deps: stamp(deps, started) })),
          };
          cache.set(key, compiled);
        }
      }

      const { out, deps } = await compiled!.result;
      for (const [file] of deps) input.compiler.addDependency(file);
      return out;
    },
  };
}

function generateCacheHash(input: string): string {
  return createHash('md5').update(input).digest('hex');
}

function countLines(s: string) {
  let num = 0;

  for (const c of s) {
    if (c === '\n') num++;
  }

  return num;
}
