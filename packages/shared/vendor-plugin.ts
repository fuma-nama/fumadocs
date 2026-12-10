import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import type { TsdownPlugin } from 'tsdown';

const packageDir = /^(.*[/\\]node_modules[/\\]((?:@[^/\\]+[/\\])?[^/\\]+))[/\\]/;

/**
 * Emit bundled packages under `dist/vendor` with their licenses.
 *
 * Unbundled builds otherwise mirror the store path of the package manager, too long for Windows once installed.
 */
export function vendorPlugin(): TsdownPlugin {
  return {
    name: 'vendor',
    outputOptions(options) {
      const { entryFileNames = '[name].js' } = options;
      return {
        ...options,
        entryFileNames: (chunk) => {
          const pattern =
            typeof entryFileNames === 'string' ? entryFileNames : entryFileNames(chunk);
          return pattern.replace('[name]', chunk.name.replace(/^.*node_modules\//, 'vendor/'));
        },
      };
    },
    async generateBundle(_, bundle) {
      const packages = new Map<string, string>();
      for (const output of Object.values(bundle)) {
        if (output.type !== 'chunk') continue;
        for (const id of output.moduleIds) {
          const match = packageDir.exec(id);
          if (match) packages.set(match[2].replaceAll('\\', '/'), match[1]);
        }
      }

      for (const [name, dir] of packages) {
        // with the notices of the code that the package adapted
        const licenses = (await readdir(dir)).filter((file) =>
          /^(licen[cs]e|notice|third-party-notices)/i.test(file),
        );
        if (licenses.length === 0) throw new Error(`no license file in ${dir}`);

        for (const file of licenses) {
          this.emitFile({
            type: 'asset',
            fileName: `vendor/${name}/${file}`,
            source: await readFile(path.join(dir, file)),
          });
        }
      }
    },
  };
}
