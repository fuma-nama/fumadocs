import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import type { Evaluator } from '@/core';
import { NodeModulesRegex } from '@/macro/options';

/**
 * Bundle the module with Bun into `outDir`, then import it. Packages in `node_modules` are imported by their paths: a
 * workspace package can't resolve its own dependencies from `outDir`.
 *
 * @param tsconfig - the tsconfig of the app, in place of the ones that Bun finds
 */
export function createBunEvaluator(outDir: string, tsconfig?: string): Evaluator {
  return async (entry, { transform, compiler } = {}) => {
    const { outputs } = await Bun.build({
      entrypoints: [entry],
      target: 'bun',
      tsconfig,
      plugins: [
        {
          name: 'fumadocs-mdx:evaluate',
          setup(build) {
            build.onResolve({ filter: /^[^./]/ }, ({ path: request, resolveDir }) => {
              if (path.isAbsolute(request)) return;
              try {
                const resolved = Bun.resolveSync(request, resolveDir);
                if (NodeModulesRegex.test(resolved)) return { path: resolved, external: true };
              } catch {
                // left to the bundler
              }
            });
            build.onLoad({ filter: /.*/ }, async ({ path: file }) => {
              if (NodeModulesRegex.test(file)) return;
              compiler?.addDependency(file);
              if (!transform || !/\.[cm]?[jt]sx?$/.test(file)) return;
              const code = await Bun.file(file).text();
              return { contents: transform(code, file) ?? code };
            });
          },
        },
      ],
    });

    const file = path.join(outDir, `evaluate-${randomUUID()}.mjs`);
    await Bun.write(file, outputs[0]);
    try {
      return await import(/* turbopackIgnore: true */ pathToFileURL(file).href);
    } finally {
      await fs.rm(file, { force: true });
    }
  };
}
