import { expect, test } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import * as radix from '../src/components/inline-toc';
import * as base from '@fumadocs/base-ui/components/inline-toc';

const items = [
  { title: 'Installation', url: '#installation', depth: 2 },
  { title: 'Configuration', url: '#configuration', depth: 3 },
];

test.each([
  ['Radix UI', radix],
  ['Base UI', base],
] as const)(
  '%s: the inline TOC is a native disclosure with its links in the server HTML',
  (_, { InlineTOC }) => {
    const html = renderToStaticMarkup(<InlineTOC items={items} />);

    expect(html).toMatch(/^<details class="[^"]*"><summary /);
    expect(html).toContain('<a href="#installation"');
    expect(html).toContain('<a href="#configuration"');
    expect(renderToStaticMarkup(<InlineTOC items={items} defaultOpen />)).toMatch(
      /^<details open="" /,
    );
  },
);
