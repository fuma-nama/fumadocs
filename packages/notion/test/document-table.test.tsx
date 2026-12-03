import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { HeroTable as BaseTable } from '../../base-ui/src/components/hero-table';
import { HeroTable as RadixTable } from '../../radix-ui/src/components/hero-table';

describe.each([
  ['base-ui', BaseTable],
  ['radix-ui', RadixTable],
] as const)('%s document table', (_, Table) => {
  it('keeps table content and semantics inside the secondary HeroUI container', () => {
    const html = renderToStaticMarkup(
      <Table className="fd-hero-table">
        <table aria-label="Results">
          <caption>Results by group</caption>
          <thead>
            <tr>
              <th scope="col" colSpan={2}>
                Group
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">A</th>
              <td>
                <a href="/details">Details</a>
              </td>
            </tr>
          </tbody>
        </table>
      </Table>,
    );

    expect(html).toContain('table-root--secondary');
    expect(html).toContain('aria-label="Results"');
    expect(html).toContain('<caption>Results by group</caption>');
    expect(html).toContain('colSpan="2"');
    expect(html).toContain('scope="row"');
    expect(html).toContain('href="/details"');
  });
});
