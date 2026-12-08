import { expect, test } from 'vitest';
import { markdownToHtml } from '../src/markdown-to-html';

test('same-chapter links retain their heading targets', async () => {
  const markdown = [
    '[First](#getting-started), [second](#getting-started-1), [setup](#setup)',
    '## Getting started',
    '## Getting started',
    '## Installation [#setup]',
  ].join('\n\n');
  const html = await markdownToHtml(markdown, '.', '.');

  expect(html).toContain('<a href="#getting-started">First</a>');
  expect(html).toContain('<h2 id="getting-started">Getting started</h2>');
  expect(html).toContain('<h2 id="getting-started-1">Getting started</h2>');
  expect(html).toContain('<h2 id="setup">Installation</h2>');
});
