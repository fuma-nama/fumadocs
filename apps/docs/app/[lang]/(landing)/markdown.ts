import { md } from 'fumadocs-core/server';
import { i18n } from '@/lib/i18n';
import { baseUrl } from '@/lib/metadata';
import { source } from '@/lib/source';

/** throws, so a moved docs page fails the build instead of leaving a dead link or count */
export function docsPage(path: string) {
  const page = source.getPageByUrl(path, i18n.defaultLanguage);
  if (!page) throw new Error(`no docs page at ${path}`);
  return page;
}

export async function docsSource(path: string): Promise<string> {
  const { data } = docsPage(path);
  if (!('getText' in data)) throw new Error(`no Markdown source at ${path}`);
  return data.getText('raw');
}

export function url(path: string): string {
  return new URL(path, baseUrl).href;
}

export const block = md.indent(0);

export async function row(
  { title, body }: { title: string; body?: string },
  ...more: (string | Promise<string>)[]
) {
  const parts = [`## ${title}`];
  if (body) parts.push(body);
  for (const part of more) parts.push(await part);
  return block`${parts.join('\n\n')}`;
}

export function shell(command: string): string {
  return `\`\`\`bash\n${command}\n\`\`\``;
}
