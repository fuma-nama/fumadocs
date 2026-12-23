import type { Feature } from '@/features';
import { docs } from './docs';
import { addMdxComponents, addMdxPlugin, mdxOptionsInclude, requiresMdxConfig } from './utils';

export const typeTable: Feature = {
  id: 'type-table',
  title: 'Auto Type Table',
  description: 'generate tables from TypeScript types in MDX with `<auto-type-table>`',
  requires: [docs],
  supports: requiresMdxConfig,
  detect: (project) => mdxOptionsInclude(project, 'remarkAutoTypeTable'),
  async apply(ctx) {
    const { satteri } = ctx.project.source;
    ctx.addDependencies({ 'fumadocs-typescript': null });
    if (satteri) ctx.addDependencies({ '@fumadocs/satteri': null });
    await addMdxPlugin(ctx, [satteri ? 'mdastPlugins' : 'remarkPlugins'], {
      name: 'remarkAutoTypeTable',
      call: satteri ? 'remarkAutoTypeTable()' : 'remarkAutoTypeTable',
      imports: [
        {
          from: satteri ? '@fumadocs/satteri/remark-auto-type-table' : 'fumadocs-typescript',
          named: ['remarkAutoTypeTable'],
        },
      ],
    });
    await addMdxComponents(ctx, ['TypeTable'], {
      from: 'fumadocs-ui/components/type-table',
      named: ['TypeTable'],
    });
    ctx.note(
      `Generate the table of a type with \`<auto-type-table path="./types.ts" name="ButtonProps" />\`. \`types.ts\` sits next to the page and exports the types of the installed package:

import type { ComponentProps } from 'react';
import type { Button } from 'my-library';

export type { ClientOptions } from 'my-library';
// only the props of the library, not those of its HTML element
export type ButtonProps = Pick<ComponentProps<typeof Button>, 'variant' | 'onPress'>;`,
    );
  },
};
