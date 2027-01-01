import {
  createGenerator,
  remarkAutoTypeTable,
  type RemarkAutoTypeTableOptions,
  typeTableToMarkdown,
} from '../src';
import { fileURLToPath } from 'url';
import { expect, test } from 'vitest';
import * as path from 'node:path';
import * as fs from 'node:fs/promises';
import { createProcessor } from '@mdx-js/mdx';
import { remarkHeading } from 'fumadocs-core/mdx-plugins/remark-heading';
import { remarkStructure } from 'fumadocs-core/mdx-plugins/remark-structure';
import { remarkLLMs } from 'fumadocs-core/mdx-plugins/remark-llms';
import type { Highlighter } from 'fumadocs-core/highlight';

const relative = (s: string): string => path.resolve(fileURLToPath(new URL(s, import.meta.url)));

const generator = createGenerator({
  tsconfigPath: relative('../tsconfig.json'),
  cache: false,
});

test('Run', async () => {
  const file = relative('./fixtures/test.ts');

  const result = await Promise.all(
    ['Test1', 'Test2', 'Test3', 'Test4'].map((name) => {
      return generator.generateDocumentation({ path: file }, name);
    }),
  );

  await expect(JSON.stringify(result.flat(), null, 2)).toMatchFileSnapshot(
    './fixtures/test.output.json',
  );
});

test('Run on MDX files', async () => {
  const file = relative('./fixtures/test.mdx');
  const processor = createProcessor({
    remarkPlugins: [
      [
        remarkAutoTypeTable,
        {
          generator,
        } as RemarkAutoTypeTableOptions,
      ],
    ],
  });

  const output = await processor.process({
    path: file,
    value: await fs.readFile(file, 'utf-8'),
  });
  await expect(String(output.value)).toMatchFileSnapshot('./fixtures/test.output.js');
});

test('Search records of props', async () => {
  const file = relative('./fixtures/test.mdx');
  const processor = createProcessor({
    remarkPlugins: [[remarkAutoTypeTable, { generator }], remarkHeading, remarkStructure],
  });

  const output = await processor.process({
    path: file,
    value: await fs.readFile(file, 'utf-8'),
  });
  expect(output.data.structuredData).toMatchInlineSnapshot(`
    {
      "contents": [
        {
          "content": "| \`name\` | \`string\` | The name of player Default: \`Henry\` |
    | ------ | -------- | ----------------------------------- |",
          "heading": "type-table-test-2.ts-Player-name",
          "table": "type-table-test-2.ts-Player",
        },
        {
          "content": "| \`age\` | \`timestamp\` |     |
    | ----- | ----------- | --- |",
          "heading": "type-table-test-2.ts-Player-age",
          "table": "type-table-test-2.ts-Player",
        },
      ],
      "headings": [],
    }
  `);
});

test('search records link to the custom type table ID', async () => {
  const processor = createProcessor({
    remarkPlugins: [[remarkAutoTypeTable, { generator }], remarkHeading, remarkStructure],
  });
  const output = await processor.process(
    '<auto-type-table id="example" type="{ name: string }" />',
  );

  expect(output.data.structuredData).toMatchObject({
    contents: [{ table: 'example', heading: 'example-name' }],
  });
});

test('Inline type tables', async () => {
  const [a] = await generator.generateTypeTable({ type: '{ a: string }' });
  const [b] = await generator.generateTypeTable({ type: '{ b: number }' });
  expect(a?.id).toBeDefined();
  expect(a?.id).not.toBe(b?.id);
  expect(typeTableToMarkdown(a!)).toMatchInlineSnapshot(`
    "| Prop | Type     | Description |
    | ---- | -------- | ----------- |
    | \`a\`  | \`string\` |             |"
  `);
});

test('Markdown of type tables', async () => {
  const file = relative('./fixtures/test.mdx');
  const processor = createProcessor({
    remarkPlugins: [
      [remarkAutoTypeTable, { generator }],
      [remarkLLMs, { _data: true }],
    ],
  });

  const output = await processor.process({
    path: file,
    value: await fs.readFile(file, 'utf-8'),
  });
  expect(output.data.markdown).toMatchInlineSnapshot(`
    "### Player

    Player in the room

    | Prop   | Type     | Description                         |
    | ------ | -------- | ----------------------------------- |
    | \`name\` | \`string\` | The name of player Default: \`Henry\` |
    | \`age\`  | \`number\` |                                     |
    "
  `);
});

test('Run on MDX files with your own highlighter', async () => {
  const file = relative('./fixtures/test.mdx');
  const highlighter: Highlighter = {
    codeToHast: (code, { lang }) => ({
      type: 'root',
      children: [{ type: 'text', value: lang + code }],
    }),
  };
  const processor = createProcessor({
    remarkPlugins: [[remarkAutoTypeTable, { generator, highlighter }]],
  });

  const output = await processor.process({ path: file, value: await fs.readFile(file, 'utf-8') });
  expect(String(output.value)).toContain('children: "tstimestamp"');
});
