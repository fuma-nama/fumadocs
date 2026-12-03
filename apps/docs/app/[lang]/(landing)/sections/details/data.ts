import type { Element, ElementContent, Root } from 'hast';
import type { SearchResult, SearchResultRecord } from 'fumadocs-core/search/client';

function h(tagName: string, ...children: (ElementContent | string)[]): Element {
  return {
    type: 'element',
    tagName,
    properties: {},
    children: children.map((child) =>
      typeof child === 'string' ? { type: 'text', value: child } : child,
    ),
  };
}

function root(element: Element): Root {
  return { type: 'root', children: [element] };
}

const url = '/docs/headless/internationalization/config#hide-locale-prefix';

/** the row the device selects */
export const answer = 'always';

function row(mode: string, description: string): SearchResultRecord {
  return {
    id: mode,
    type: 'text',
    url,
    content: `| \`${mode}\` | ${description} |`,
    hastContent: root(
      h('table', h('tbody', h('tr', h('td', h('code', mode)), h('td', description)))),
    ),
  };
}

/** the search the device shows before anyone types */
export const seed: SearchResult = {
  query: 'hide prefix',
  items: [
    {
      id: 'hide-locale-prefix',
      type: 'heading',
      url,
      content: 'Hide Locale Prefix',
      hastContent: root(h('p', 'Hide Locale Prefix')),
    },
    {
      type: 'table',
      id: answer,
      columns: 2,
      header: root(h('table', h('thead', h('tr', h('th', 'Mode'), h('th', 'Description'))))),
      rows: [
        row(answer, 'Always hide the prefix, detect locale from cookies'),
        row('never', 'Never hide the prefix (default)'),
      ],
    },
  ],
};
