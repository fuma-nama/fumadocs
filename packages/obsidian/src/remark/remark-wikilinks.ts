import type { Nodes, Parent, Root, RootContent } from 'mdast';
import type { Transformer } from 'unified';
import type { MdxJsxFlowElement } from 'mdast-util-mdx';
import { replaceSource } from 'fumadocs-core/mdx-plugins/stringifier';
import { getFileHref, getFilePath, getHeadingHash } from '@/utils/get-refs';
import { ParsedFile } from '@/build-storage';
import { VaultResolver } from '@/build-resolver';
import { walk } from '@/utils/mdast-walk';

declare module 'mdast' {
  interface LinkData {
    isWikiLink?: boolean;
  }
}

const RegexWikilink = /!?\[\[(?<content>([^\]]|\\])+)]]/g;
const RegexContent =
  /^(?<name>(?:\\#|\\\||[^#|])*)(?:#(?<heading>(?:\\\||[^|])+))?(?:\|(?<alias>.+))?$/;

export interface RemarkWikilinksOptions {
  resolver: VaultResolver;
}

export function remarkWikilinks({ resolver }: RemarkWikilinksOptions): Transformer<Root, Root> {
  return (tree, file) => {
    if (!file.data.source) return;
    const sourceFile = file.data.source;

    function resolveChildren(parent: Parent) {
      const children: RootContent[] = [];
      for (const child of parent.children) {
        if (child.type === 'text' && child.value.includes('[[')) {
          replaceSource(file, child, (s) => toText(s.stringify(child)));
          children.push(...resolveText(child.value, sourceFile, resolver));
          continue;
        }

        if ('children' in child) resolveChildren(child);
        children.push(child);
      }
      parent.children = children;
    }

    walk<Nodes>(tree, (node, index, parent) => {
      if (node.type !== 'paragraph' && node.type !== 'heading' && node.type !== 'tableCell') return;
      if (typeof index !== 'number' || !parent) return;

      resolveChildren(node);
      // a table cell can't be split, its embeds stay inside
      if (node.type !== 'tableCell') parent.children.splice(index, 1, ...splitEmbeds(node));
    });
  };
}

/** Split a node around the note embeds in it, they are blocks. */
function splitEmbeds(node: RootContent): RootContent[] {
  if (!('children' in node) || node.type === 'mdxJsxFlowElement') return [node];
  const out: RootContent[] = [];
  let inline: RootContent[] = [];

  function flush() {
    if (inline.some((child) => child.type !== 'text' || child.value.trim().length > 0))
      out.push({ ...node, children: inline } as RootContent);
    inline = [];
  }

  for (const child of node.children) {
    for (const part of splitEmbeds(child)) {
      if (part.type === 'mdxJsxFlowElement') {
        flush();
        out.push(part);
      } else {
        inline.push(part);
      }
    }
  }
  if (out.length === 0) return [node];

  flush();
  return out;
}

/** wikilinks as their text, embeds have none */
function toText(markdown: string): string {
  return markdown.replace(RegexWikilink, (link, content: string) =>
    link.startsWith('!') ? '' : (RegexContent.exec(content)?.groups?.alias ?? content),
  );
}

function resolveText(text: string, sourceFile: ParsedFile, resolver: VaultResolver): RootContent[] {
  const output: RootContent[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(RegexWikilink)) {
    const resolved = resolveWikilink(match[0].startsWith('!'), match[1], sourceFile, resolver);
    if (!resolved) continue;
    if (lastIndex < match.index)
      output.push({ type: 'text', value: text.slice(lastIndex, match.index) });

    output.push(resolved);
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) output.push({ type: 'text', value: text.slice(lastIndex) });
  return output;
}

function resolveWikilink(
  isEmbed: boolean,
  content: string,
  sourceFile: ParsedFile,
  resolver: VaultResolver,
): RootContent | undefined {
  const match = RegexContent.exec(content);
  if (!match?.groups) return;

  const { name, heading, alias } = match.groups as {
    name: string;
    heading?: string;
    alias?: string;
  };

  const isHeadingOnly = name.length === 0 && heading;

  if (isEmbed) {
    const ref = isHeadingOnly ? sourceFile : resolver.resolveAny(name, sourceFile.path);

    if (!ref || ref.format === 'data') {
      console.warn(`failed to resolve ${name} wikilink`);
      return;
    }

    if (ref.format === 'content') {
      console.warn(
        'some features of embed content blocks are not supported yet, use at your own risk.',
      );

      return {
        type: 'mdxJsxFlowElement',
        name: 'include',
        attributes: [],
        children: [
          {
            type: 'paragraph',
            children: [
              {
                type: 'text',
                value:
                  getFilePath(ref, sourceFile) + (heading ? `#${getHeadingHash(heading)}` : ''),
              },
            ],
          },
        ],
      } satisfies MdxJsxFlowElement;
    }

    if (alias) console.warn('we do not support specifying image size like `![[image.png|300]].');

    return {
      type: 'image',
      url: ref.url ?? getFileHref(ref, sourceFile, heading),
      alt: name,
    };
  }

  let url: string;

  if (isHeadingOnly) {
    url = `#${getHeadingHash(heading)}`;
  } else {
    const ref = resolver.resolveAny(name, sourceFile.path);

    if (!ref) {
      console.warn(`failed to resolve ${name} wikilink`);
      return;
    }

    url = getFileHref(ref, sourceFile, heading);
  }

  return {
    type: 'link',
    url,
    data: {
      isWikiLink: true,
    },
    children: [
      {
        type: 'text',
        value: alias ?? content,
      },
    ],
  };
}
