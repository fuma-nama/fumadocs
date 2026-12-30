import fs from 'node:fs/promises';
import type { Dirent } from 'node:fs';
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

/** replace `{name}` with the value of that name, others are kept */
export function fillGuide(text: string, values: Record<string, string>): string {
  return text.trim().replace(/\{([a-z-]+)\}/g, (match, name: string) => values[name] ?? match);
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

interface Folder {
  /** names of pages and folders, without extension */
  items: Set<string>;
  meta?: string;
}

/** a page without its frontmatter and code blocks */
function prose(content: string) {
  return content.replace(/^---\n[\s\S]*?\n---\n|^(`{3,})[\s\S]*?^\1$/gm, '');
}

/** mistakes in a page that pass the build, with the hint for the pages that have one */
const pageChecks: {
  test: (content: string) => boolean;
  hint: (pages: string, typeTable: string) => string;
}[] = [
  {
    test: (content) => /^title: Hello World$/m.test(content),
    hint: (pages) => `Still a sample page of the template: ${pages}.`,
  },
  {
    test: (content) => /^(---\n[\s\S]*?\n---\n)?\s*# /.test(content),
    hint: (pages) =>
      `Starts with a \`# \` heading, while a page already renders its \`title\`: ${pages}.`,
  },
  {
    test: (content) =>
      /\bthe (schema|spec|readme|changelog|source code) (says|declares|notes|lists|describes|states|mentions|doesn't say|does not say)\b/i.test(
        content,
      ),
    hint: (pages) =>
      `Tells the reader where a fact comes from, like "the schema says": ${pages}. State the fact itself, and leave out what the sources don't say.`,
  },
  {
    test: (content) =>
      /^\|(.*\|)?\s*Type\s*\|.*\n\|[ :|-]+\|\s*$|^<TypeTable\b/m.test(prose(content)),
    hint: (pages, typeTable) =>
      `Has a hand-written table of types: ${pages}. When its rows are the fields of a TypeScript type, generate the table with \`<auto-type-table>\`, set up by ${typeTable}.`,
  },
  {
    // a word that reads as code, unlike `GitHub` or `Node.js`, and that the page uses as a name:
    // inline code, or a name in a code block that is called, assigned or a key
    test: (content) => {
      const names = new Set<string>();
      for (const [block, , inline] of content.matchAll(
        /^(`{3,})[\s\S]*?^\1$|`(--[\w-]+|[A-Za-z_$][\w$.]*)(\(\))?`/gm,
      )) {
        if (inline) names.add(inline);
        else
          for (const [name] of block.matchAll(
            /--[\w-]+|[A-Za-z_$][\w$]*(\.[A-Za-z_$][\w$]*)*(?=[ \t]*[(:=<])/g,
          ))
            names.add(name);
      }

      for (const [, heading] of prose(content).matchAll(/^#{2,6} (.+)$/gm)) {
        const words = heading
          .replace(/`[^`]*`/g, ' ')
          .trim()
          .split(/\s+/);
        const isCode = (word: string, i: number) => {
          word = word.replace(/(\(\))?[,:?!]?$/, '');
          return (
            names.has(word) &&
            ((i === 0 && /^[a-z]/.test(word)) ||
              /^--|^[a-z]\w*\.|[a-z][A-Z]|[A-Z]{2}[a-z]|_/.test(word))
          );
        };
        if (words.some(isCode)) return true;
      }
      return false;
    },
    hint: (pages) =>
      `Has a heading with a name from the code in plain text, like \`## beforeRequest\`: ${pages}. Write the name as inline code: \`\`## \`beforeRequest\` \`\`.`,
  },
  {
    test: (content) => {
      const text = prose(content);
      return !/^### /m.test(text) && (text.match(/^## /gm)?.length ?? 0) >= 8;
    },
    hint: (pages) =>
      `Is a flat list of 8 or more \`##\` sections: ${pages}. Group the parts of a topic under its \`##\` heading with \`###\`, like the options of a reference page.`,
  },
  {
    // paragraphs only: no lists, tables or JSX
    test: (content) =>
      prose(content)
        .split(/\n\s*\n/)
        .some(
          (text) =>
            !/^\s*([<|#>]|[-*+] |\d+\. |(im|ex)port )/.test(text) && text.split(/\s+/).length > 40,
        ),
    hint: (pages) =>
      `Has a paragraph of over 40 words: ${pages}. Keep the point the reader needs there, and move or delete the rest.`,
  },
];

export interface HintOptions {
  cwd: string;
  /** relative to `cwd` */
  contentDirs: string[];
  /** the folder of the app code, relative to `cwd` */
  srcDir: string;
  /** `type-table` of the guides */
  typeTable: string;
}

/** mistakes in the content and the home page that pass the build */
export async function findHints({
  cwd,
  contentDirs,
  srcDir,
  typeTable,
}: HintOptions): Promise<string[]> {
  const hints: string[] = [];
  const code = (items: Iterable<string>) => Array.from(items, (item) => `\`${item}\``).join(', ');

  const homeFile = path.join(srcDir, 'components/home-page.tsx');
  const home = await fs.readFile(path.join(cwd, homeFile), 'utf-8').catch(() => '');
  if (/'Say (what|who)|'Name (the|another)|name: 'Product'/.test(home))
    hints.push(`\`${homeFile}\` still has its placeholder text, set the \`content\` at its top.`);

  const folders = new Map<string, Folder>();
  const failed = new Map<(typeof pageChecks)[number], string[]>();
  const roots = new Set<string>();
  const entries: Dirent[] = [];
  for (const dir of contentDirs) {
    const root = path.join(cwd, dir);
    roots.add(root);
    entries.push(
      ...(await fs.readdir(root, { recursive: true, withFileTypes: true }).catch(() => [])),
    );
  }
  for (const entry of entries) {
    const file = path.join(entry.parentPath, entry.name);
    let folder = folders.get(entry.parentPath);
    if (!folder) folders.set(entry.parentPath, (folder = { items: new Set() }));

    if (entry.isDirectory()) folder.items.add(entry.name);
    else if (entry.name === 'meta.json') folder.meta = file;
    else if (/\.mdx?$/.test(entry.name)) {
      const name = entry.name.slice(0, entry.name.lastIndexOf('.'));
      // a page of another language, like `page.cn.mdx`
      if (name.includes('.')) continue;
      folder.items.add(name);

      const content = await fs.readFile(file, 'utf-8');
      for (const check of pageChecks) {
        if (!check.test(content)) continue;
        const pages = failed.get(check);
        if (pages) pages.push(path.relative(cwd, file));
        else failed.set(check, [path.relative(cwd, file)]);
      }
    }
  }

  for (const check of pageChecks) {
    const pages = failed.get(check);
    if (!pages) continue;
    const more = pages.length > 5 ? ` and ${pages.length - 5} more` : '';
    hints.push(check.hint(code(pages.slice(0, 5)) + more, typeTable));
  }

  for (const [dir, { items, meta }] of folders) {
    if (!meta) continue;
    const data = await fs
      .readFile(meta, 'utf-8')
      .then(JSON.parse)
      .catch(() => ({}));
    if (!Array.isArray(data.pages)) continue;

    const file = path.relative(cwd, meta);
    // the content directory and root folders have no index page of their own
    const hasIndex = !data.root && !roots.has(dir);
    const hidden = new Set(items);
    if (hasIndex) hidden.delete('index');
    const missing: string[] = [];
    let rest = false;

    for (const item of data.pages as string[]) {
      if (item === '...' || item === 'z...a') rest = true;
      // separators, links like `[Text](url)`, and the rest items
      if (/^(---|external:|\.\.\.$|z\.\.\.a$)|\]\(/.test(item)) continue;
      // `!item`, `...folder`, `./path/to/page`
      const [name] = item
        .replace(/^(!|\.\.\.)/, '')
        .replace(/^\.\//, '')
        .split('/');
      if (name === 'index' && hasIndex && item === name)
        hints.push(
          `\`${file}\` lists \`index\` in \`pages\`, so the index page is a separate item inside the folder. Remove it from \`pages\` to open the page by clicking the folder instead.`,
        );
      if (!items.has(name) && !/^[!.]/.test(item)) missing.push(name);
      hidden.delete(name);
    }

    if (missing.length > 0)
      hints.push(
        `\`${file}\` lists ${code(missing)} in \`pages\`, but its folder has no page or folder of that name. Write it, or remove it from \`pages\` and from the links to it, unless a tool generates it.`,
      );

    if (!rest && hidden.size > 0)
      hints.push(
        `\`${file}\` sets \`pages\` without ${code(hidden)}, so they are hidden from the sidebar. List them, or add \`"..."\` to include the rest.`,
      );
  }

  return hints;
}
