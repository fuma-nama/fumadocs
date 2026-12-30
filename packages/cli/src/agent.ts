import fs from 'node:fs/promises';
import path from 'node:path';
import type { Framework } from '@/project';
import plan from '@/guides/plan.md?raw';
import write from '@/guides/write.md?raw';
import markdown from '../../../apps/docs/content/docs/(framework)/[framework]/markdown/index.mdx?raw';

/** the placeholders of the guides */
export type GuideValues = {
  framework: Framework;
  /** the command that prints the guides, like `npx @fumadocs/cli@latest agent` */
  command: string;
  /** the command that builds the site */
  build: string;
} & Record<
  // where to learn the setup of a tool: a command in backticks, or a link
  | 'type-table'
  | 'twoslash'
  | 'screenshots'
  | 'openapi'
  | 'graphql'
  | 'asyncapi'
  | 'internationalization',
  string
>;

/** replace each `{name}` with its value */
export function fillGuide(text: string, values: Record<string, string>): string {
  text = text.trim();
  for (const [name, value] of Object.entries(values)) text = text.replaceAll(`{${name}}`, value);
  return text;
}

/** the guides that are the same for every site with Fumadocs */
export function getGuide(name: 'plan' | 'write', values: GuideValues): string {
  if (name === 'plan') return fillGuide(plan, values);
  return `${fillGuide(write, values)}\n\n${syntax(values.framework)}`;
}

/** the page of the docs on Markdown, as it's written */
function syntax(framework: Framework) {
  return `# Markdown Syntax

The source of the page on Markdown in the docs. Content in \`<show when={...}>\` applies when its condition is true for the framework of the project. Links are relative to https://fumadocs.dev, and \`.md\` at the end of a page gives its Markdown.

${markdown.replaceAll('](/docs/markdown/', `](/docs/${framework}/markdown/`).trim()}`;
}

export interface HintOptions {
  cwd: string;
  /** the folder of the content, relative to `cwd` */
  contentDir: string;
  /** the folder of the app code, relative to `cwd` */
  srcDir: string;
}

/** what the agent left undone, and the build doesn't report */
export async function findHints({ cwd, contentDir, srcDir }: HintOptions): Promise<string[]> {
  const hints: string[] = [];

  const homeFile = path.join(srcDir, 'components/home-page.tsx');
  const home = await fs.readFile(path.join(cwd, homeFile), 'utf-8').catch(() => '');
  // texts of every template
  if (
    home.includes('Say what your product is for in one line.') ||
    home.includes('Say what the reader gets from it.')
  )
    hints.push(`\`${homeFile}\` still has its placeholder text, set the \`content\` at its top.`);

  const files = await fs
    .readdir(path.join(cwd, contentDir), { recursive: true, withFileTypes: true })
    .catch(() => []);
  for (const file of files)
    if (file.name === 'meta.json') hints.push(...(await findMetaHints(cwd, file.parentPath)));

  return hints;
}

/** pages that the `meta.json` of `dir` lists without a file, or doesn't list */
async function findMetaHints(cwd: string, dir: string): Promise<string[]> {
  const file = path.join(dir, 'meta.json');
  const { pages }: { pages?: string[] } = await fs
    .readFile(file, 'utf-8')
    .then(JSON.parse)
    // the build reports it
    .catch(() => ({}));
  if (!pages) return [];

  const names = new Set<string>();
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const { name, ext } = path.parse(entry.name);
    if (entry.isDirectory()) names.add(entry.name);
    // `page.cn.mdx` is a translation of `page.mdx`
    else if ((ext === '.mdx' || ext === '.md') && !name.includes('.')) names.add(name);
  }

  // the page of the folder itself
  const unlisted = new Set(names);
  unlisted.delete('index');
  const missing: string[] = [];
  for (const item of pages) {
    if (item === '...' || item === 'z...a') unlisted.clear();
    // `!page` and `...folder`
    else if (item.startsWith('!')) unlisted.delete(item.slice(1));
    else if (item.startsWith('...')) unlisted.delete(item.slice(3));
    else if (names.has(item)) unlisted.delete(item);
    // not separators, links and paths
    else if (!item.startsWith('---') && !item.includes('](') && !item.includes('/'))
      missing.push(item);
  }

  const hints: string[] = [];
  const metaFile = path.relative(cwd, file);
  const code = (items: Iterable<string>) => Array.from(items, (item) => `\`${item}\``).join(', ');
  if (missing.length > 0)
    hints.push(
      `\`${metaFile}\` lists ${code(missing)} in \`pages\`, but its folder has no page or folder of that name. Write it, or remove it from \`pages\` and from the links to it, unless a tool generates it.`,
    );
  if (unlisted.size > 0)
    hints.push(
      `\`${metaFile}\` sets \`pages\` without ${code(unlisted)}, so they are hidden from the sidebar. List them, or add \`"..."\` to include the rest.`,
    );
  return hints;
}
