import fs from 'node:fs/promises';
import type { FactoryPlugin } from '../config';
import { check } from '../prompt';
import * as fumadocs from './fumadocs';
import * as fumapress from './fumapress';

interface Integration {
  /** a site with one of these uses it */
  packages: string[];
  /** how to make the config load */
  setup: string;
  /** what it adds to the config */
  plugin?: FactoryPlugin;
}

/** the first match counts, sites with Fumapress have the packages of Fumadocs too */
const integrations: Integration[] = [
  {
    packages: ['fumapress', '@fumapress/astro'],
    setup: fumapress.setup,
    plugin: fumadocs.plugin,
  },
  {
    packages: [
      'fumadocs-core',
      'fumadocs-ui',
      '@fumadocs/base-ui',
      '@fumadocs/radix-ui',
      '@fumadocs/astro',
    ],
    setup: fumadocs.setup,
    plugin: fumadocs.plugin,
  },
];

/** for every other site, from the docs alone */
const setup = `Find the docs of this project, and how it builds and checks them. Create \`factory.config.ts\` in the current folder of the site, unless it's there, and make \`${check}\` pass. The config is plain data, it needs no package:

   \`\`\`ts
   export default {
     // the pages, and what they use, relative to the root of the repository
     include: ['website/docs', 'website/static'],
     // generated pages and translations
     ignore: [],
     // commands that have to pass, in the folder of this file
     checks: ['npm run build'],
   };
   \`\`\`

   - \`include\` also needs the file that lists the pages, like the config of a sidebar, or new pages can't be found by readers.
   - Change nothing else of the site for it, and add no package.`;

/** the integration for the site in the current directory */
export async function integration(): Promise<Omit<Integration, 'packages'>> {
  // docs can be without packages of npm
  const manifest = await fs.readFile('package.json', 'utf8').catch(() => '{}');
  const { dependencies, devDependencies } = JSON.parse(manifest);
  const installed = { ...dependencies, ...devDependencies };
  for (const item of integrations) if (item.packages.some((name) => name in installed)) return item;
  return { setup };
}
