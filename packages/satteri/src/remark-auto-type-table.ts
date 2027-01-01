import { defineMdastPlugin, markdownToHast } from 'satteri';
import type { ElementContent, Nodes, Root } from 'hast';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  MdxJsxAttributeNode as MdxJsxAttribute,
  MdxJsxExpressionAttributeNode as MdxJsxExpressionAttribute,
  MdxJsxFlowElement,
} from 'satteri';
import { createHighlights } from 'fumadocs-core/highlight/highlights';
import { rehypeCodeFromHighlighter } from 'fumadocs-core/mdx-plugins/rehype-code.core';
import {
  createGenerator,
  type DocEntry,
  type RawTag,
  type RemarkAutoTypeTableOptions,
  type TypeTableProps,
  typeTableToMarkdown,
  typeTableToStructuredData,
} from 'fumadocs-typescript';
import { replaceNode } from './stringifier';
import { jsxToSource } from './utils';

export type { RemarkAutoTypeTableOptions } from 'fumadocs-typescript';

type RenderHast = (value: string) => Nodes | Promise<Nodes>;

function parseTags(tags: RawTag[]) {
  const typed: {
    default?: string;
    params?: { name: string; description?: string }[];
    returns?: string;
  } = {};

  for (const { name: key, text } of tags) {
    if (key === 'default' || key === 'defaultValue') {
      typed.default = text;
      continue;
    }

    if (key === 'param') {
      // `name description` or `name - description`
      const [, name = '', description = ''] = /^\s*(\S*)\s*(?:-(?:\s+|$))?(.*)$/s.exec(text) ?? [];

      typed.params ??= [];
      typed.params.push({
        name,
        description: description.trim(),
      });
      continue;
    }

    if (key === 'returns') typed.returns = text;
  }

  return typed;
}

async function buildTypeProp(
  entries: DocEntry[],
  renderType: RenderHast,
  renderMarkdown: RenderHast,
): Promise<string> {
  async function onItem(entry: DocEntry) {
    let node = '{';
    const tags = parseTags(entry.tags);
    node += `type: ${jsxToSource(await renderType(entry.simplifiedType))},`;
    node += `typeDescription: ${jsxToSource(await renderType(entry.type))},`;
    node += `required: ${JSON.stringify(entry.required)},`;

    if (entry.typeHref) {
      node += `typeDescriptionLink: ${JSON.stringify(entry.typeHref)},`;
    }
    if (tags.default) node += `default: ${jsxToSource(await renderType(tags.default))},`;
    if (tags.returns) node += `returns: ${jsxToSource(await renderMarkdown(tags.returns))},`;
    if (tags.params) {
      const params = await Promise.all(
        tags.params.map(async ({ name, description }) => {
          let param = '{';
          param += `name: ${JSON.stringify(name)},`;
          if (description) {
            param += `description: ${jsxToSource(await renderMarkdown(description))},`;
          }
          param += '}';
          return param;
        }),
      );
      node += `parameters: [${params.join(', ')}],`;
    }
    if (entry.description)
      node += `description: ${jsxToSource(await renderMarkdown(entry.description))},`;
    if (entry.deprecated) node += `deprecated: true,`;

    node += '}';
    return node;
  }

  let prop = '{';
  for (const entry of entries) {
    prop += `${JSON.stringify(entry.name)}: ${await onItem(entry)},`;
  }
  prop += '}';
  return prop;
}

export function remarkAutoTypeTable(config: RemarkAutoTypeTableOptions = {}) {
  const {
    name = 'auto-type-table',
    outputName = 'TypeTable',
    options: generateOptions = {},
    generator = createGenerator(),
    renderMarkdown: renderMarkdownOption,
    renderType: renderTypeOption,
    highlighter = createHighlights(),
  } = config;

  const renderType: RenderHast =
    renderTypeOption ??
    (async (type) => {
      await highlighter.loadLanguage?.('ts');
      const nodes = highlighter.codeToHast(type, { lang: 'ts', structure: 'inline' });
      return {
        type: 'element',
        tagName: 'span',
        properties: { class: 'shiki' },
        children: [
          {
            type: 'element',
            tagName: 'code',
            properties: {},
            children: nodes.children as ElementContent[],
          },
        ],
      };
    });

  // code blocks here have no title
  const highlightCode = rehypeCodeFromHighlighter(highlighter, { parseMetaString: undefined });
  const renderMarkdown: RenderHast =
    renderMarkdownOption ??
    (async (md) => {
      md = md.replace(/{@link (?<link>[^}]*)}/g, '$1');
      const tree = markdownToHast(md, { features: { gfm: true }, position: false }) as Root;
      await highlightCode(tree, null as never, () => undefined);
      return tree;
    });

  return defineMdastPlugin({
    name: 'remark-auto-type-table',
    async mdxJsxFlowElement(node, ctx) {
      if (node.name !== name) return;

      const props: TypeTableProps = {};
      const attributes: (MdxJsxAttribute | MdxJsxExpressionAttribute)[] = [];
      let customId: string | undefined;
      for (const attr of node.attributes) {
        if (attr.type !== 'mdxJsxAttribute') {
          attributes.push(attr);
          continue;
        }
        switch (attr.name) {
          case 'cwd':
            props.cwd = true;
            break;
          case 'path':
          case 'name':
          case 'type':
            if (typeof attr.value === 'string') props[attr.name] = attr.value;
            break;
          case 'id':
            if (typeof attr.value === 'string') customId = attr.value;
            else attributes.push(attr);
            break;
          default:
            attributes.push(attr);
        }
      }

      const filePath = ctx.fileURL ? fileURLToPath(ctx.fileURL) : undefined;
      let basePath = props.cwd ? ctx.data._cwd : generateOptions.basePath;
      if (filePath) basePath ??= path.dirname(filePath);

      const output = await generator.generateTypeTable(props, {
        ...generateOptions,
        basePath,
      });

      const children: MdxJsxFlowElement[] = [];
      for (const doc of output) {
        const id = customId ?? `type-table-${doc.id}`;
        children.push({
          type: 'mdxJsxFlowElement',
          name: outputName,
          attributes: [
            {
              type: 'mdxJsxAttribute',
              name: 'id',
              value: id,
            },
            {
              type: 'mdxJsxAttribute',
              name: 'type',
              value: {
                type: 'mdxJsxAttributeValueExpression',
                value: await buildTypeProp(doc.entries, renderType, renderMarkdown),
              },
            },
            ...attributes,
          ],
          children: [],
          data: { structuredData: { contents: typeTableToStructuredData(id, doc.entries) } },
        });
      }

      replaceNode(ctx, node, children, () => {
        let markdown = '';
        for (const doc of output)
          markdown += `${markdown ? '\n\n' : ''}${typeTableToMarkdown(doc)}`;
        return markdown;
      });
    },
  });
}
