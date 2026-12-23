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
import studio from '@/templates/home/studio.tsx?raw';
import studioGraphics from '@/templates/home/studio.graphics.tsx?raw';
import studioTheme from '@/templates/home/studio.css?raw';

interface Template {
  label: string;
  hint: string;
  page: string;
  theme: string;
  /** what the page draws with, in a file beside it so that the page stays short */
  graphics?: string;
}

/** the art styles of the site: a home page filled through its `content`, and the typefaces */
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
  studio: {
    label: 'Studio',
    hint: 'a full landing page, for a product with a screenshot, a demo or code to show and several reasons to use it: the product large on the first screen, whose layout follows from what it shows, then sections that each prove one reason with a graphic drawn from data',
    page: studio,
    graphics: studioGraphics,
    theme: studioTheme,
  },
} satisfies Record<string, Template>;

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
    const { page, theme: css, graphics }: Template = templates[template];
    // with a server, code is highlighted there instead of loading the highlighter in the browser
    const render = (source: string) =>
      framework === 'next' || framework === 'waku'
        ? source
            .replaceAll(
              'fumadocs-ui/components/dynamic-codeblock',
              'fumadocs-ui/components/codeblock.rsc',
            )
            .replaceAll('DynamicCodeBlock', 'ServerCodeBlock')
        : source;

    await ctx.write(file, render(page));
    if (graphics)
      await ctx.write(path.join(path.dirname(file), 'home-graphics.tsx'), render(graphics));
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
