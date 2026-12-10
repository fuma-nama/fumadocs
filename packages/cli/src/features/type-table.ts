import type { Feature } from '@/features';
import type { ImportSpec } from '@/codemod';
import { docs } from './docs';
import { addMdxComponents, addMdxPlugin, mdxOptionsInclude, requiresMdxConfig } from './utils';

const generator = `const generator = createGenerator({
  cache: createFileSystemGeneratorCache('.cache/fumadocs-typescript'),
});`;

export const typeTable: Feature = {
  id: 'type-table',
  title: 'Auto Type Table',
  description: 'generate tables from TypeScript types in MDX with `<auto-type-table>`',
  requires: [docs],
  supports: requiresMdxConfig,
  detect: (project) => mdxOptionsInclude(project, 'remarkAutoTypeTable'),
  async apply(ctx) {
    const { satteri } = ctx.project.source;
    const named = ['createGenerator', 'createFileSystemGeneratorCache'];
    const imports: ImportSpec[] = satteri
      ? [
          { from: 'fumadocs-typescript', named },
          { from: '@fumadocs/satteri/remark-auto-type-table', named: ['remarkAutoTypeTable'] },
        ]
      : [{ from: 'fumadocs-typescript', named: ['remarkAutoTypeTable', ...named] }];

    ctx.addDependencies({ 'fumadocs-typescript': null });
    if (satteri) ctx.addDependencies({ '@fumadocs/satteri': null });
    await addMdxPlugin(ctx, [satteri ? 'mdastPlugins' : 'remarkPlugins'], {
      name: 'remarkAutoTypeTable',
      call: satteri ? 'remarkAutoTypeTable({ generator })' : '[remarkAutoTypeTable, { generator }]',
      imports,
      declaration: generator,
    });
    await addMdxComponents(ctx, ['TypeTable'], {
      from: 'fumadocs-ui/components/type-table',
      named: ['TypeTable'],
    });
    await ctx.append('.gitignore', ['.cache']);
    ctx.note(
      'Generate the table of a type with `<auto-type-table path="./file.ts" name="MyType" />`, `path` is relative to the MDX file.',
    );
  },
};
