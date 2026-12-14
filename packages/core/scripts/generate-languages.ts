import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

interface LanguageModule {
  default: { name: string; aliases: Record<string, number> };
}

const out = fileURLToPath(new URL('../src/highlight/languages.ts', import.meta.url));
const dir = path.dirname(fileURLToPath(import.meta.resolve('@pierre/highlights/langs/typescript')));
const { version } = JSON.parse(await fs.readFile(path.join(dir, '../../package.json'), 'utf8')) as {
  version: string;
};

// modules like `ts` re-export `typescript`, keep the module named after the language
const modules = new Map<string, LanguageModule['default']>();
for (const file of await fs.readdir(dir)) {
  if (!file.endsWith('.js') || file.endsWith('.workerd.js')) continue;
  const { default: language } = (await import(path.join(dir, file))) as LanguageModule;
  modules.set(language.name, language);
}

let loaders = '';
let entries = '';
for (const [name, language] of [...modules].sort(([a], [b]) => a.localeCompare(b))) {
  const id = name.replace(/-(\w)/g, (_, c: string) => c.toUpperCase());
  loaders += `const ${id}: Loader = () => import('@pierre/highlights/langs/${name}');\n`;
  for (const alias of new Set([name, ...Object.keys(language.aliases)])) {
    entries += `['${alias}', ${id}],\n`;
  }
}

await fs.writeFile(
  out,
  `// Generated from @pierre/highlights ${version} by \`pnpm generate:languages\`.
import type { Language } from '@pierre/highlights/core';

type Loader = () => Promise<{ default: Language }>;

${loaders}
/** The language modules of Highlights by name and alias, it has no index of them. */
export const languages = new Map<string, Loader>([
${entries}]);
`,
);
