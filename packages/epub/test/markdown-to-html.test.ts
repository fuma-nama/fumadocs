import { expect, test } from 'vitest';
import { markdownToHtml } from '../src/markdown-to-html';

test('tasks show their state as text', async () => {
  const html = await markdownToHtml('- [x] Install\n  - [ ] Configure\n- Read', '.', '.');

  expect(html).toContain('[x] Install');
  expect(html).toContain('[ ] Configure');
  expect(html).not.toContain('<input');
});

test('same-chapter links retain their heading targets', async () => {
  const markdown = [
    '[First](#getting-started), [second](#getting-started-1), [setup](#setup), [next](#setup-1)',
    '## Getting started',
    '## Getting started',
    '## Installation [#setup]',
    '## Setup',
  ].join('\n\n');
  const html = await markdownToHtml(markdown, '.', '.');

  expect(html).toContain('<a href="#getting-started">First</a>');
  expect(html).toContain('<h2 id="getting-started">Getting started</h2>');
  expect(html).toContain('<h2 id="getting-started-1">Getting started</h2>');
  expect(html).toContain('<h2 id="setup">Installation</h2>');
  expect(html).toContain('<a href="#setup-1">next</a>');
  expect(html).toContain('<h2 id="setup-1">Setup</h2>');
});
