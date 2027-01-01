import type { Transformer } from 'unified';
import type { Nodes, Root } from 'mdast';
import { stripTypes } from '@fumari/oxc-wasm';
import { generateCodeBlockTabs, parseCodeBlockAttributes } from '@/mdx-plugins/codeblock-utils';
import { replaceSource } from './stringifier';
import { walk } from './utils';

export interface TypeScriptToJavaScriptOptions {
  /**
   * Persist Tab value (Fumadocs UI only)
   *
   * @defaultValue false
   */
  persist?:
    | {
        id: string;
      }
    | false;

  defaultValue?: 'js' | 'ts';

  /**
   * Transform all TypeScript codeblocks by default, without a trigger
   */
  disableTrigger?: boolean;
}

/**
 * A remark plugin to transform TypeScript codeblocks into two tabs of codeblocks with its JS variant.
 *
 * Add `ts2js` to enable transformation:
 * ````md
 * ```tsx ts2js
 * import { ReactNode } from "react";
 *
 * export default function Layout({ children }: { children: ReactNode }) {
 *     return <div>{children}</div>
 * }
 * ```
 * ````
 */
export function remarkTypeScriptToJavaScript({
  persist = false,
  defaultValue = 'ts',
  disableTrigger = false,
}: TypeScriptToJavaScriptOptions = {}): Transformer<Root> {
  return (tree, file) => {
    walk<Nodes>(tree, (node, idx, parent) => {
      if (node.type !== 'code' || typeof idx !== 'number' || !parent) return;
      const lang = node.lang;
      if (lang !== 'ts' && lang !== 'tsx') return;

      const meta = parseCodeBlockAttributes(node.meta ?? '', ['ts2js']);
      if (!disableTrigger && !('ts2js' in meta.attributes)) return;

      let js: string;
      try {
        js = stripTypes(node.value, lang);
      } catch (error) {
        // a block that only `disableTrigger` converts stays TypeScript
        if (!('ts2js' in meta.attributes)) return 'skip';
        return file.fail(error as Error, node);
      }

      // the tabs are generated, their Markdown is the authored code block
      replaceSource(file, node, (s) => s.stringify(node));
      parent.children[idx] = generateCodeBlockTabs({
        persist,
        defaultValue,
        triggers: [
          {
            value: 'ts',
            children: [{ type: 'text', value: 'TypeScript' }],
          },
          {
            value: 'js',
            children: [{ type: 'text', value: 'JavaScript' }],
          },
        ],
        tabs: [
          {
            value: 'ts',
            children: [
              {
                type: 'code',
                lang: node.lang,
                meta: meta.rest,
                value: node.value,
              },
            ],
          },
          {
            value: 'js',
            children: [
              {
                type: 'code',
                lang: lang === 'tsx' ? 'jsx' : 'js',
                meta: typeof meta.attributes.ts2js === 'string' ? meta.attributes.ts2js : meta.rest,
                value: js,
              },
            ],
          },
        ],
      });

      return 'skip';
    });
  };
}
