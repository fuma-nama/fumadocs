import type { ReactNode } from 'react';
import type { StructuredDataContent } from '@/mdx-plugins/remark-structure';
import { markdownTable } from '@/mdx-plugins/stringifier';

export interface SortedResult<Content = string> {
  id: string;
  url: string;
  type: 'page' | 'heading' | 'text';
  content: Content;

  /**
   * breadcrumbs to be displayed on UI
   */
  breadcrumbs?: Content[];

  /** the table of a table row, unique in its page */
  table?: string;
}

export type ReactSortedResult = SortedResult<ReactNode>;

/**
 * A table row as structured data: a Markdown table of the row, after the header row of its table.
 */
export function tableRowToStructuredData({
  table,
  heading,
  row,
  header,
}: {
  /** the id of its table, unique in its page */
  table: string;
  heading?: string;
  /** the cells, as inline Markdown */
  row: string[];
  /** the cells of the header row, tables like the props of type tables have none */
  header?: string[];
}): StructuredDataContent {
  return {
    heading,
    content: markdownTable(header ? [header, row] : [row]),
    table,
  };
}
