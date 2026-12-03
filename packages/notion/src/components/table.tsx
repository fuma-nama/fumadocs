import { HeroTable } from './hero-table';
import type { NotionBlockOfType } from '../blocks';
import { NotionRichText } from '../rich-text';

export function NotionTable({ block }: { block: NotionBlockOfType<'table'> }) {
  const rows = block.children?.filter(
    (child): child is NotionBlockOfType<'table_row'> => child.type === 'table_row',
  );
  if (!rows || rows.length === 0) return null;

  const header = block.table.has_column_header ? rows[0] : undefined;
  const body = header ? rows.slice(1) : rows;

  return (
    <HeroTable className="fd-hero-table my-5 max-w-full">
      <table data-notion-block="table">
        {header ? (
          <thead>
            <tr>
              {header.table_row.cells.map((cells, index) => (
                <th key={index} scope="col">
                  <NotionRichText value={cells} />
                </th>
              ))}
            </tr>
          </thead>
        ) : null}
        <tbody>
          {body.map((row) => (
            <tr key={row.id}>
              {row.table_row.cells.map((cells, index) =>
                block.table.has_row_header && index === 0 ? (
                  <th key={index} scope="row">
                    <NotionRichText value={cells} />
                  </th>
                ) : (
                  <td key={index}>
                    <NotionRichText value={cells} />
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </HeroTable>
  );
}
