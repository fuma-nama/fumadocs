import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import type { Evaluator } from '@/core';
import { NodeModulesRegex } from '@/macro/options';

/**
 * Bundle the module with Rolldown into `outDir`, then import it on Node.js. Packages in `node_modules` are imported by
 * their paths: a workspace package can't resolve its own dependencies from `outDir`.
 */
export function createRolldownEvaluator(outDir: string): Evaluator {
  // the aliases of an explicit tsconfig apply to every module, `true` leaves out the files it doesn't include, like MDX
  const tsconfig = existsSync('tsconfig.json') ? path.resolve('tsconfig.json') : true;

  return async (entry, { code, transform } = {}) => {
    const { build } = await import('rolldown');
    const file = path.join(outDir, `evaluate-${randomUUID()}.mjs`);
    // the modules it loads, the output leaves out the ones whose values it inlines
    const inputs = new Set<string>();
    await build({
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
            const [file] = id.split('?', 2);
            if (path.isAbsolute(file)) inputs.add(file);
            return transform?.(code, file) ?? undefined;
          },
        },
      ],
    });

    try {
      const exports = await import(/* turbopackIgnore: true */ pathToFileURL(file).href);
      return { exports, inputs: Array.from(inputs) };
    } finally {
      await fs.rm(file, { force: true });
    }
  };
}
