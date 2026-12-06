import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import type { Evaluator } from '@/core';
import { NodeModulesRegex } from '@/macro/options';

/**
 * Bundle the module with Rolldown into `outDir`, then import it on Node.js. Packages in `node_modules` are imported by
 * their paths: a workspace package can't resolve its own dependencies from `outDir`.
 */
export function createRolldownEvaluator(
  outDir: string,
  /** the `tsconfig` option of Rolldown */
  tsconfig: string | boolean = true,
): Evaluator {
  return async (entry, { code, transform } = {}) => {
    const { build } = await import('rolldown');
    const file = path.join(outDir, `evaluate-${randomUUID()}.mjs`);
    const { output } = await build({
      input: entry,
      platform: 'node',
      tsconfig,
      // resolve like Node.js, which runs the output
      resolve: { conditionNames: ['node', 'import'], mainFields: ['main'] },
      transform: { jsx: 'react-jsx' },
      logLevel: 'silent',
      // one file, local dynamic imports included
      output: { file, format: 'esm', codeSplitting: false },
      plugins: [
        {
          name: 'fumadocs-mdx:evaluate',
          async resolveId(source, importer, options) {
            // as is, its code replaces the file
            if (source === entry) return entry;
            if (source.startsWith('.') || path.isAbsolute(source)) return;
            const resolved = await this.resolve(source, importer, options);
            if (resolved && NodeModulesRegex.test(resolved.id))
              return { id: pathToFileURL(resolved.id).href, external: true };
            return resolved;
          },
          load(id) {
            if (id === entry && code !== undefined) return { code, moduleType: 'js' };
          },
          transform(code, id) {
            return transform?.(code, id.split('?', 2)[0]) ?? undefined;
          },
        },
      ],
    });

    try {
      const exports = await import(/* turbopackIgnore: true */ pathToFileURL(file).href);
      const inputs: string[] = [];
      for (const id of output[0].moduleIds) if (path.isAbsolute(id)) inputs.push(id);
      return { exports, inputs };
    } finally {
      await fs.rm(file, { force: true });
    }
  };
}
