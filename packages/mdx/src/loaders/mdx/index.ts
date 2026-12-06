import { frontmatter } from 'fumadocs-core/content/md/frontmatter';
import type { Loader, LoaderOutput } from '@/loaders/adapter';
import { z } from 'zod';
import type { DocCollectionItem } from '@/config/build';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import type { ConfigLoader } from '@/loaders/config';
import { slash } from '@/utils/codegen';
import { isDynamicPath, type PageData } from 'fumadocs-core/source';
import { compileCode, frontmatterCode, mtime, resolveFrontmatter, stamp } from '@/loaders/mdx/code';
import { readFileParams } from '@/loaders/meta';
import { resolveLastModified } from '@/loaders/mdx/last-modified';
import { hasFrontmatterCode } from '../../../../shared/frontmatter-code';

const querySchema = z.looseObject({
  only: z.literal(['frontmatter', 'all']).default('all'),
  collection: z.string().optional(),
  workspace: z.string().optional(),
  macro_id: z.string().optional(),
});

const cacheEntry = z.object({
  code: z.string(),
  map: z.any().optional(),
  hash: z.string().optional(),
});

type CacheEntry = z.infer<typeof cacheEntry>;

/** the output of a file, with the modification times of the files it read */
interface Compiled {
  value: string;
  deps: [string, number][];
  out: LoaderOutput | null;
}

export function createMdxLoader({ getCore }: ConfigLoader): Loader {
  const uncached: Loader = {
    async load({ getSource, development: isDevelopment, query, compiler, filePath, importsOnly }) {
      let core = await getCore();
      // macro collections live on the root core, read it before switching to a workspace
      const macro = core.macro;
      const value = await getSource();
      const matter = frontmatter(value);
      const {
        collection: collectionName,
        workspace,
        only,
        macro_id: macroId,
      } = querySchema.parse(query);
      if (workspace) {
        core = core.getWorkspaces().get(workspace) ?? core;
      }

      let after: (() => Promise<void>) | undefined;
      const { experimentalBuildCache = false } = core.getConfig().global;
      if (
        !isDevelopment &&
        !importsOnly &&
        experimentalBuildCache &&
        only === 'all' &&
        // the frontmatter in code depends on the files it imports, a dynamic file on meta files
        !hasFrontmatterCode(matter.content) &&
        !isDynamicPath(slash(filePath))
      ) {
        const cacheDir = experimentalBuildCache;
        // macro ids contain path separators, keep the key a valid file name
        const scope = (macroId ?? collectionName ?? 'global').replace(/[^a-zA-Z0-9_-]/g, '_');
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
      if (macro && macroId !== undefined) {
        const resolved = await macro.resolve(macroId);
        for (const input of resolved.inputs) compiler.addDependency(input);

        const item = resolved.collection;
        if (item.type === 'docs') docCollection = item.docs;
        else if (item.type === 'doc') docCollection = item;
      } else {
        const collection = collectionName ? core.getCollection(collectionName) : undefined;

        switch (collection?.type) {
          case 'doc':
            docCollection = collection;
            break;
          case 'docs':
            docCollection = collection.docs;
            break;
        }
      }

      // ensure the line number is correct in errors
      const source = '\n'.repeat(countLines(matter.matter)) + matter.content;
      const code = await frontmatterCode(core, docCollection, { filePath, source, isDevelopment });

      const validate = (data: Record<string, unknown>) =>
        docCollection
          ? core.transformFrontmatter({ collection: docCollection, filePath, source: value }, data)
          : data;

      const staticParams = docCollection
        ? await readFileParams(
            core,
            docCollection.dir,
            filePath,
            (matter.data as PageData).staticParams,
            compiler.addDependency,
          )
        : undefined;

      const { data, code: dataCode } = await resolveFrontmatter({
        filePath,
        code,
        yaml: matter.data as Record<string, unknown>,
        staticParams,
        validate,
        addDependency: compiler.addDependency,
        // lazy collections read the head
        listed: only === 'frontmatter' || !docCollection?.async,
      });
      if (only === 'frontmatter') {
        // the head of a lazy page: its data before loading
        const lastModified = await resolveLastModified(docCollection, filePath);
        const extras: string[] = [];
        if (dataCode) extras.push(dataCode);
        if (lastModified) extras.push(`lastModified: new Date(${lastModified.getTime()})`);
        const head = `export default ${
          extras.length > 0
            ? `{ ...${JSON.stringify(data)}, ${extras.join(', ')} }`
            : JSON.stringify(data)
        };`;
        return { code: code && dataCode ? compileCode(code.imports + head, 'tsx') : head };
      }

      const { buildMDX } = await import('@/loaders/mdx/build');
      const compiled = await buildMDX(core, docCollection, {
        isDevelopment,
        source: code ? code.content : source,
        tree: code?.tree,
        filePath,
        frontmatter: data,
        frontmatterCode: dataCode,
        importsOnly,
        _compiler: compiler,
      });

      const out: LoaderOutput = {
        code: compiled.code,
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
      const compiled = cache.get(key) as Compiled | undefined;
      if (
        compiled?.value === value &&
        compiled.deps.every(([file, time]) => mtime(file) === time)
      ) {
        for (const [file] of compiled.deps) input.compiler.addDependency(file);
        return compiled.out;
      }

      // saving a page recompiles it, like for inputs that plugins don't report
      const deps = new Set<string>([input.filePath]);
      const started = Date.now();
      const out = await uncached.load({
        ...input,
        getSource: () => value,
        compiler: {
          addDependency(file) {
            deps.add(file);
            input.compiler.addDependency(file);
          },
        },
      });
      cache.set(key, { value, out, deps: stamp(deps, started) } satisfies Compiled);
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
