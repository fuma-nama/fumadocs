import { expect, test } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { CodeBlock, Pre } from '../src/components/codeblock';

test('code blocks are focusable without being unnamed region landmarks', () => {
  const html = renderToStaticMarkup(
    <>
      <CodeBlock title="source.config.ts">
        <Pre>a</Pre>
      </CodeBlock>
      <CodeBlock>
        <Pre>b</Pre>
      </CodeBlock>
    </>,
  );

  expect(html).not.toContain('role="region"');
  expect(html.match(/tabindex="0"/g)).toHaveLength(2);
});
