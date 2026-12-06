import { expect, test } from 'vitest';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import remarkDirective from 'remark-directive';
import { defineCollections } from '@/config';
import { buildConfig } from '@/config/build';
import { createCore } from '@/core';
import { buildMDX } from '@/loaders/mdx/build';

test('processed Markdown is on by default and keeps the authored source', async () => {
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures/remark-include');
  const core = createCore({
    configPath: 'source.config.ts',
    environment: 'test',
    outDir: '.source',
  });
  const config = buildConfig(
    {
      docs: defineCollections({
        type: 'doc',
        dir,
      }),
      default: { mdxOptions: { rehypeCodeOptions: false, remarkPlugins: [remarkDirective] } },
    },
    process.cwd(),
  );
  await core.init({ config });

  const collection = config.collections.get('docs');
  if (collection?.type !== 'doc') throw new Error('missing collection');
  const { code } = await buildMDX(core, collection, {
    filePath: path.join(dir, 'page.mdx'),
    source: [
      "import { Callout } from './callout';",
      '',
      '# Title',
      '',
      '![Diagram](/images/diagram.png)',
      '',
      '- Steps:',
      '',
      '  <include>./code.ts#a</include>',
      '',
      '> <include>./test.mdx#section-in-jsx</include>',
    ].join('\n'),
    isDevelopment: false,
  });

  expect(JSON.parse(/^ {2}return (".+");$/m.exec(code)![1])).toMatchInlineSnapshot(`
    "# Title [#title]

    ![Diagram](/images/diagram.png)

    - Steps:

      \`\`\`ts
      console.log('hello world');
      \`\`\`

    > This is My Test.
    >
    > ### Nested Heading [#nested-heading]
    >
    > \`\`\`ts
    > console.log('Hello World');
    > \`\`\`
    "
  `);
});
