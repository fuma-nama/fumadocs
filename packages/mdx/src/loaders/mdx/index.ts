import { frontmatter } from 'fumadocs-core/content/md/frontmatter';
import type { Loader, LoaderInput, LoaderOutput } from '@/loaders/adapter';
import { z } from 'zod';
import type { DocCollectionItem } from '@/macro/eval';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import type { ConfigLoader } from '@/loaders/config';
import { Dependencies, type Core } from '@/core';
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
  time: z.number(),
  deps: z.object({
    files: z.array(z.string()),
    unresolved: z.array(z.object({ context: z.string(), request: z.string() })),
  }),
});

type CacheEntry = z.infer<typeof cacheEntry>;

/** the output of a file, with the files it read */
interface Compiled {
  value: string;
  deps: Dependencies;
  out: LoaderOutput;
}

interface CompileInput extends LoaderInput {
  compiler: Dependencies;
}

async function compile(
  core: Core,
  { getSource, development: isDevelopment, query, compiler, filePath, importsOnly }: CompileInput,
  sharedDir: string | undefined,
): Promise<LoaderOutput> {
  const value = await getSource();
  const matter = frontmatter(value);
  const { only, macro_id: macroId } = querySchema.parse(query);

  let after: (() => Promise<void>) | undefined;
  const { experimentalBuildCache } = core.getConfig();
  const cacheDir = experimentalBuildCache ?? sharedDir;
  if (!isDevelopment && !importsOnly && cacheDir && only === 'all') {
    // macro ids contain path separators, keep the key a valid file name
    const scope = (macroId ?? 'global').replace(/[^a-zA-Z0-9_-]/g, '_');
    const cacheKey = `${scope}_${generateCacheHash(filePath)}`;

    const cached = await fs
      .readFile(path.join(cacheDir, cacheKey), 'utf-8')
      .then((content) => cacheEntry.parse(JSON.parse(content)))
      .catch(() => null);

    if (
      cached &&
      cached.hash === generateCacheHash(value) &&
      // an output shared since this process started is of the same build
      (experimentalBuildCache !== undefined || cached.time > performance.timeOrigin)
    ) {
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
          time: Date.now(),
          deps: compiler.toJSON(),
        } satisfies CacheEntry),
      );
    };
  }

  let docCollection: DocCollectionItem | undefined;
  if (core.macro && macroId !== undefined)
    docCollection = await core.macro.resolve(macroId, compiler);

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

export function createMdxLoader(
  { getCore }: ConfigLoader,
  /** where the processes of a build share their outputs, for a bundler that loads a file in several of them */
  sharedDir?: string,
): Loader {
  return {
    async load(input) {
      const core = await getCore(input.compiler);
      // the store of this config, a later config has a new one
      const { cache } = core;
      const value = await input.getSource();
      // the environments of a bundler, like the client and the server of Vite, load a file with the same input
      const key = `mdx:${input.filePath}:${JSON.stringify(input.query)}:${input.development}:${input.importsOnly}`;
      const compiled = cache.get(key) as Compiled | undefined;
      if (compiled?.value === value && !compiled.deps.changed()) {
        compiled.deps.addTo(input.compiler);
        return compiled.out;
      }

      const deps = new Dependencies();
      // saving a page recompiles it, like for inputs that plugins don't report
      deps.addDependency(input.filePath);
      try {
        const out = await compile(
          core,
          { ...input, getSource: () => value, compiler: deps },
          sharedDir,
        );
        cache.set(key, { value, out, deps } satisfies Compiled);
        return out;
      } finally {
        deps.addTo(input.compiler);
      }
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
