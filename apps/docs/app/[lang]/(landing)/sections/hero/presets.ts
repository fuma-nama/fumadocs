import { readFile } from 'node:fs/promises';

const names = {
  neutral: 'Neutral',
  black: 'Black',
  vitepress: 'VitePress',
  dusk: 'Dusk',
  catppuccin: 'Catppuccin',
  ocean: 'Ocean',
  purple: 'Purple',
  solar: 'Solar',
  emerald: 'Emerald',
  ruby: 'Ruby',
  aspen: 'Aspen',
  shadcn: 'shadcn/ui',
};

export interface Preset {
  id: keyof typeof names;
  name: string;
  /**
   * `@theme` tokens on `:root`. The browser drops what only Tailwind compiles (`@apply`,
   * `@variant`), as `@import` gives the page its defaults already.
   */
  css: string;
}

/** traced for `/` in next.config */
export async function loadPresets(): Promise<Preset[]> {
  return Promise.all(
    (Object.keys(names) as Preset['id'][]).map(async (id) => ({
      id,
      name: names[id],
      css: (await readFile(`./node_modules/fumadocs-ui/css/${id}.css`, 'utf8')).replace(
        /@theme(?: static)?(?= *\{)/g,
        ':root',
      ),
    })),
  );
}
