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

const page = '/docs/headless/internationalization/config';
const section = `${page}#hide-locale-prefix`;

function row(mode: string, description: string): SearchResultRecord {
  return {
    id: mode,
    type: 'text',
    url: section,
    table: 'table-0',
    content: `| Mode | Description |\n| --- | --- |\n| \`${mode}\` | ${description} |`,
    hastContent: root(
      h('table', h('tbody', h('tr', h('td', h('code', mode)), h('td', description)))),
    ),
  };
}

export const result: SearchResult = {
  query: 'hide prefix',
  items: [
    {
      id: 'configuration',
      type: 'page',
      url: page,
      content: 'Configuration',
      breadcrumbs: ['Docs', 'Fumadocs Core', 'API References', 'Internationalization'],
      hastContent: root(h('p', 'Configuration')),
    },
    {
      id: 'hide-locale-prefix',
      type: 'heading',
      url: section,
      content: 'Hide Locale Prefix',
      hastContent: root(h('p', 'Hide Locale Prefix')),
    },
    {
      id: 'hide-locale-prefix-text',
      type: 'text',
      url: section,
      content:
        'To hide the locale prefix (e.g. `/en/page` -> `/page`), use the `hideLocale` option.',
      hastContent: root(
        h(
          'p',
          'To hide the locale prefix (e.g. ',
          h('code', '/en/page'),
          ' -> ',
          h('code', '/page'),
          '), use the ',
          h('code', 'hideLocale'),
          ' option.',
        ),
      ),
    },
    {
      type: 'table',
      id: 'always',
      columns: 2,
      header: root(h('table', h('thead', h('tr', h('th', 'Mode'), h('th', 'Description'))))),
      rows: [
        row('always', 'Always hide the prefix, detect locale from cookies'),
        row('never', 'Never hide the prefix (default)'),
      ],
    },
  ],
};
