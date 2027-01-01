import type { Blockquote, Nodes, PhrasingContent, Root } from 'mdast';
import type { Transformer } from 'unified';
import type { VFile } from 'vfile';
import { replaceSource } from 'fumadocs-core/mdx-plugins/stringifier';
import { separate } from '@/utils/mdast-separate';
import { createCallout } from '@/utils/mdast-create';
import { resolveInternalHref, VaultResolver } from '@/build-resolver';
import { replace } from '@/utils/mdast-replace';
import { getFileHref, getHeadingHash } from '@/utils/get-refs';
import { walk } from '@/utils/mdast-walk';

const RegexCalloutHead = /^\[!(?<type>[\w-]+)](?<collapsible>[+-])?/;

export interface RemarkConvertOptions {
  resolver: VaultResolver;
}

function resolveCallout(node: Blockquote, file: VFile) {
  const head = node.children[0];
  if (!head || head.type !== 'paragraph') return;
  const textNode = head.children[0];
  if (!textNode || textNode.type !== 'text') return;

  const match = RegexCalloutHead.exec(textNode.value);
  if (!match) return;

  // not `trimStart()`, the line break ends an empty title
  textNode.value = textNode.value.slice(match[0].length).replace(/^[ \t]+/, '');
  replaceSource(file, head, (s) => s.stringify(head).replace(RegexCalloutHead, '').trimStart());

  const [title, rest] = separate(/\r?\n/, head.children) ?? [head.children];
  const body = node.children.slice(1);
  if (rest) {
    body.unshift({
      type: 'paragraph',
      children: rest as PhrasingContent[],
    });
  }

  return createCallout(
    match[1].toLowerCase(),
    // a callout can have only a body
    title.every((node) => node.type === 'text' && node.value.length === 0)
      ? []
      : [
          {
            type: 'paragraph',
            children: title as PhrasingContent[],
            // the title stands for the head in records
            position: head.position,
          },
        ],
    body,
  );
}

export function remarkConvert({ resolver }: RemarkConvertOptions): Transformer<Root, Root> {
  return (tree, file) => {
    const sourceFile = file.data.source;
    if (!sourceFile) return;

    walk<Nodes>(tree, (node) => {
      if (node.type === 'blockquote') {
        const callout = resolveCallout(node, file);
        if (callout) replace(node, callout);

        return;
      }

      if (node.type === 'link' || node.type === 'image' || node.type === 'definition') {
        if (node.type === 'link' && node.data?.isWikiLink) return 'skip';

        let url = node.url;
        try {
          // a fragment can encode reserved characters, like `R%26D`
          url = decodeURIComponent(url);
        } catch {
          // not percent-encoded, resolve the href as written
        }
        if (node.type !== 'image' && url.startsWith('#')) {
          const heading = url.slice(1);
          node.url = `#${getHeadingHash(heading)}`;
        } else {
          const [ref, heading] = resolveInternalHref(url, sourceFile, resolver);
          if (!ref) return 'skip';

          node.url = getFileHref(ref, sourceFile, heading);
        }

        return 'skip';
      }
    });
  };
}
