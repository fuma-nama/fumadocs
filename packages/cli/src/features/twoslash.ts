import type { Feature } from '@/features';
import { addVitePlugin } from '@/codemod';
import { docs } from './docs';
import {
  addCssImport,
  addMdxComponents,
  addMdxPlugin,
  editOrNote,
  mdxOptionsInclude,
  requiresMdxConfig,
} from './utils';

export const twoslash: Feature = {
  id: 'twoslash',
  title: 'Twoslash',
  description:
    'type-check TypeScript code blocks and show their types on hover, with ```ts twoslash',
  requires: [docs],
  supports: requiresMdxConfig,
  detect: (project) => mdxOptionsInclude(project, 'transformerTwoslash'),
  async apply(ctx) {
    const { framework, configFile } = ctx.project;
    ctx.addDependencies({ 'fumadocs-twoslash': null });
    await addMdxPlugin(ctx, ['rehypeCodeOptions', 'transformers'], {
      name: 'transformerTwoslash',
      call: 'transformerTwoslash()',
      init: '...(rehypeCodeDefaultOptions.transformers ?? [])',
      imports: [
        { from: 'fumadocs-twoslash', named: ['transformerTwoslash'] },
        { from: 'fumadocs-core/mdx-plugins', named: ['rehypeCodeDefaultOptions'] },
      ],
    });
    await addMdxComponents(ctx, ['...Twoslash'], {
      from: 'fumadocs-twoslash/ui',
      namespace: 'Twoslash',
    });

    if (!(await addCssImport(ctx, 'fumadocs-twoslash/twoslash.css')))
      ctx.note(
        `Add the styles to your global CSS file:\n@import 'fumadocs-twoslash/twoslash.css';`,
      );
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
    ctx.note('Show the types of a TypeScript code block on hover with ```ts twoslash.');
  },
};
