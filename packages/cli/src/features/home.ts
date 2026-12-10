import fs from 'node:fs/promises';
import path from 'node:path';
import type { Feature } from '@/features';
import { exists } from '@/utils/fs';
import { docs } from './docs';
import { findCssEntry } from './utils';
import minimal from '@/templates/home/minimal.tsx?raw';
import minimalTheme from '@/templates/home/minimal.css?raw';
import y2k from '@/templates/home/y2k.tsx?raw';
import y2kTheme from '@/templates/home/y2k.css?raw';
import plotter from '@/templates/home/plotter.tsx?raw';
import plotterTheme from '@/templates/home/plotter.css?raw';

/** the art styles of the site: a home page that takes the same `content`, and the typefaces */
const templates = {
  minimal: {
    label: 'Minimal',
    hint: 'calm and exact, fits most products: the initial of the name as one large flat form',
    page: minimal,
    theme: minimalTheme,
  },
  y2k: {
    label: 'Y2K',
    hint: 'technical and playful, for tools with a strong character: a manual cover with the name in constructed lettering',
    page: y2k,
    theme: y2kTheme,
  },
  plotter: {
    label: 'Plotter',
    hint: 'fine and precise, for data, security and infrastructure: a pen drawing of ordered squares',
    page: plotter,
    theme: plotterTheme,
  },
};

export const home: Feature<{ template: keyof typeof templates }> = {
  id: 'home',
  title: 'Home Page',
  description: 'replace the home page and the typefaces of the site with another art style',
  requires: [docs],
  options: {
    template: {
      message: 'Which art style suits the brand?',
      choices: Object.entries(templates).map(([value, { label, hint }]) => ({
        value: value as keyof typeof templates,
        label,
        hint,
      })),
    },
  },
  async apply(ctx, { template }) {
    const { cwd, baseDir, config, framework } = ctx.project;
    const file = path.join(baseDir, config.aliases.componentsDir, 'home-page.tsx');
    const theme = path.join(baseDir, config.aliases.cssDir, 'theme.css');
    const rendered = await exists(path.join(cwd, file));
    const { theme: css } = templates[template];
    let { page } = templates[template];
    // with a server, code is highlighted there instead of loading the highlighter in the browser
    if (framework === 'next' || framework === 'waku')
      page = page
        .replaceAll(
          'fumadocs-ui/components/dynamic-codeblock',
          'fumadocs-ui/components/codeblock.rsc',
        )
        .replaceAll('DynamicCodeBlock', 'ServerCodeBlock');

    await ctx.write(file, page);
    await ctx.write(theme, css);
    for (const [, name] of css.matchAll(/@import '((?:@[^/']+\/)?[^/']+)/g))
      ctx.addDependencies({ [name]: null });

    if (!rendered)
      ctx.note(
        framework === 'astro'
          ? `Replace the content of your home page with \`<HomePage />\` from \`${file}\`, inside the React island of your home layout.`
          : `Replace the content of your home page with \`<HomePage />\` from \`${file}\`.`,
      );
    const entry = await findCssEntry(ctx.project);
    const imported =
      entry &&
      (await fs.readFile(path.join(cwd, entry), 'utf-8').catch(() => '')).includes('theme.css');
    if (!imported)
      ctx.note(
        `Import \`${theme}\` in your global CSS file, after its other imports. It sets the typefaces of the site, so remove the fonts your root layout loads.`,
      );
    ctx.note(
      `Set the \`content\` at the top of \`${file}\`, its comments say what each field takes.`,
    );
  },
};
