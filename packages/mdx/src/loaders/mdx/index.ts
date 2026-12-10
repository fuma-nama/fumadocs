import { frontmatter } from 'fumadocs-core/content/md/frontmatter';
import type { Loader, LoaderInput, LoaderOutput } from '@/loaders/adapter';
import { z } from 'zod';
import type { DocCollectionItem } from '@/macro/eval';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import type { ConfigLoader } from '@/loaders/config';
import { cached, type CompilerOptions, type Core, type Dependencies } from '@/core';
import { isDynamicPath } from 'fumadocs-core/source';
import { compileCode, frontmatterCode, frontmatterValue, valueCode } from '@/loaders/mdx/code';
import { resolveLastModified } from '@/loaders/mdx/last-modified';
import { slash } from '@/utils/codegen';

const querySchema = z.looseObject({
  only: z.literal(['frontmatter', 'all']).default('all'),
  macro_id: z.string().optional(),
});

const cacheEntry = z.object({
  out: z.object({
    code: z.string(),
    map: z.any().optional(),
    moduleType: z.literal(['js', 'json']).optional(),
  }),
  hash: z.string(),
  deps: z.object({
    files: z.array(z.string()),
    unresolved: z.array(z.object({ context: z.string(), request: z.string() })),
  }),
});

type CacheEntry = z.infer<typeof cacheEntry>;

/** the compile of a source, shared by its loads */
interface Compiled {
  value: string;
  load: (compiler: CompilerOptions) => Promise<LoaderOutput>;
}

async function compile(
  core: Core,
  {
    development: isDevelopment,
    query,
    filePath,
    importsOnly,
  }: Omit<LoaderInput, 'compiler' | 'getSource'>,
  value: string,
  compiler: Dependencies,
): Promise<LoaderOutput> {
  // saving a page recompiles it, like for inputs that plugins don't report
  compiler.addDependency(filePath);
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

    if (cached && cached.hash === generateCacheHash(value)) {
      for (const file of cached.deps.files) compiler.addDependency(file);
      for (const { context, request } of cached.deps.unresolved)
        compiler.addUnresolved(context, request);
      return cached.out;
    }
    after = async () => {
      await fs.mkdir(cacheDir, { recursive: true });
      await fs.writeFile(
        path.join(cacheDir, cacheKey),
        JSON.stringify({
          out,
          hash: generateCacheHash(value),
          deps: compiler.toJSON(),
        } satisfies CacheEntry),
      );
    };
  }

  let docCollection: DocCollectionItem | undefined;
  if (core.macro && macroId !== undefined)
    docCollection = await core.macro.resolve(macroId, compiler);

  const matter = frontmatter(value);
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
}

export function createMdxLoader({ getCore }: ConfigLoader): Loader {
  return {
    // `file` without the bundler's context: the shared compile outlives the load
    async load({ compiler, getSource, ...file }) {
      const core = await getCore(compiler);
      // the store of this config, a later config has a new one
      const { cache } = core;
      const value = await getSource();
      // the environments of a bundler, like the client and the server of Vite, load a file with the same input
      const key = `mdx:${file.filePath}:${JSON.stringify(file.query)}:${file.development}:${file.importsOnly}`;
      let compiled = cache.get(key) as Compiled | undefined;
      if (compiled?.value !== value) {
        compiled = { value, load: cached(true, (deps) => compile(core, file, value, deps)) };
        cache.set(key, compiled);
      }
      return compiled.load(compiler);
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
