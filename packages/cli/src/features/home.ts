import fs from 'node:fs/promises';
import path from 'node:path';
import type { Feature } from '@/features';
import { exists } from '@/utils/fs';
import { docs, findCssEntry } from './docs';

/** the art styles of the site: a home page that takes the same `content`, and the typefaces */
const templates = {
  minimal: {
    label: 'Minimal',
    hint: 'calm and exact, fits most products: the initial of the name as one large flat form',
  },
  y2k: {
    label: 'Y2K',
    hint: 'technical and playful, for tools with a strong character: a manual cover with the name in constructed lettering',
  },
  plotter: {
    label: 'Plotter',
    hint: 'fine and precise, for data, security and infrastructure: a pen drawing of ordered squares',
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
      choices: Object.entries(templates).map(([value, template]) => ({
        value: value as keyof typeof templates,
        ...template,
      })),
    },
  },
  async apply(ctx, { template }) {
    const { cwd, baseDir, config, framework } = ctx.project;
    const file = path.join(baseDir, config.aliases.componentsDir, 'home-page.tsx');
    const theme = path.join(baseDir, config.aliases.cssDir, 'theme.css');
    const rendered = await exists(path.join(cwd, file));
    await ctx.install(`home/${template}`);

    // the registry reads the dependencies of scripts only
    const css = await fs.readFile(path.join(cwd, theme), 'utf-8');
    for (const [, name] of css.matchAll(/@import '((?:@[^/']+\/)?[^/']+)/g))
      ctx.addDependencies({ [name]: null });

    // with a server, code is highlighted there instead of loading the highlighter in the browser
    if (framework === 'next' || framework === 'waku')
      await ctx.source(file, ({ s }) => {
        s.replaceAll(
          'fumadocs-ui/components/dynamic-codeblock',
          'fumadocs-ui/components/codeblock.rsc',
        );
        s.replaceAll('DynamicCodeBlock', 'ServerCodeBlock');
      });

    if (!rendered)
      ctx.note(
        framework === 'astro'
          ? `Render \`<HomePage />\` from \`${file}\` on your home page, inside the React island of your home layout.`
          : `Render \`<HomePage />\` from \`${file}\` on your home page.`,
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
