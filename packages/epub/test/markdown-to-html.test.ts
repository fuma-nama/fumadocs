import { expect, test } from 'vitest';
import { markdownToHtml } from '../src/markdown-to-html';

test('tasks show their state as text', async () => {
  const html = await markdownToHtml('- [x] Install\n  - [ ] Configure\n- Read', '.', '.');

  expect(html).toContain('[x] Install');
  expect(html).toContain('[ ] Configure');
  expect(html).not.toContain('<input');
});
