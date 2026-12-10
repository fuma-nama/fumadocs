import fs from 'node:fs/promises';
import path from 'node:path';
import type { Feature } from '@/features';
import { addVitePlugin } from '@/codemod';
import { docs } from './docs';
import {
  addMdxComponents,
  addMdxPlugin,
  editOrNote,
  findCssEntry,
  mdxOptionsInclude,
  requiresMdxConfig,
} from './utils';

const css = `@import 'fumadocs-twoslash/twoslash.css';`;

export const twoslash: Feature = {
  id: 'twoslash',
  title: 'Twoslash',
  description:
    'type-check TypeScript code blocks and show their types on hover, with ```ts twoslash',
  requires: [docs],
  supports: requiresMdxConfig,
  detect: (project) => mdxOptionsInclude(project, 'transformerTwoslash'),
  async apply(ctx) {
    const { framework, configFile, cwd } = ctx.project;
    ctx.addDependencies({ 'fumadocs-twoslash': null });
    await addMdxPlugin(ctx, ['rehypeCodeOptions', 'transformers'], {
      name: 'transformerTwoslash',
      call: "transformerTwoslash({ typesCache: createFileSystemTypesCache({ dir: '.cache/twoslash' }) })",
      init: '...(rehypeCodeDefaultOptions.transformers ?? [])',
      imports: [
        { from: 'fumadocs-twoslash', named: ['transformerTwoslash'] },
        { from: 'fumadocs-twoslash/cache-fs', named: ['createFileSystemTypesCache'] },
        { from: 'fumadocs-core/mdx-plugins', named: ['rehypeCodeDefaultOptions'] },
      ],
    });
    await addMdxComponents(ctx, ['...Twoslash'], {
      from: 'fumadocs-twoslash/ui',
      namespace: 'Twoslash',
    });

    const entry = await findCssEntry(ctx.project);
    const styles = entry && (await fs.readFile(path.join(cwd, entry), 'utf-8').catch(() => null));
    if (!entry || typeof styles !== 'string')
      ctx.note(`Add the styles to your global CSS file:\n${css}`);
    else if (!styles.includes(css)) {
      // `@import` is only valid before the other rules
      const last = styles.lastIndexOf('@import ');
      const at = last === -1 ? 0 : styles.indexOf('\n', last) + 1 || styles.length;
      await fs.writeFile(
        path.join(cwd, entry),
        `${styles.slice(0, at)}${css}\n${styles.slice(at)}`,
      );
    }
    if (framework === 'next')
      await editOrNote(
        ctx,
        configFile,
        (file) =>
          addVitePlugin(file, { name: 'typescript', call: "'typescript'" }, [
            'serverExternalPackages',
          ]),
        "Add `'typescript'` to `serverExternalPackages` of your Next.js config.",
      );
    await ctx.append('.gitignore', ['.cache']);
    ctx.note('Show the types of a TypeScript code block on hover with ```ts twoslash.');
  },
};
