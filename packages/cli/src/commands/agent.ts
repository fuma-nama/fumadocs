import fs from 'node:fs/promises';
import path from 'node:path';
import { x } from 'tinyexec';
import { loadConfig } from '@/config';
import { loadProject, type Project } from '@/project';
import { assertSupported } from '@/features';
import { findCssEntry } from '@/features/utils';
import { features } from '@/features/all';
import { home } from '@/features/home';
import { exists } from '@/utils/fs';
import overview from '@/guides/index.md?raw';
import setup from '@/guides/setup.md?raw';
import plan from '@/guides/plan.md?raw';
import write from '@/guides/write.md?raw';
import design from '@/guides/design.md?raw';
import configure from '@/guides/features.md?raw';
import markdown from '../../../../apps/docs/content/docs/(framework)/[framework]/markdown/index.mdx?raw';
import { NoFrameworkError } from './shared';

const guides: Record<string, string> = { plan, write, design, features: configure };
const cli = 'npx @fumadocs/cli@latest';
const [docs, ...optional] = features;

/** print a guide for AI agents, with facts and hints read from the project */
export async function agent(guide?: string, configFile = './cli.json') {
  if (guide !== undefined && !(guide in guides))
    throw new Error(`unknown guide: ${guide}, available: ${Object.keys(guides).join(', ')}`);

  const project = await loadConfig(configFile)
    .then((config) => loadProject(config))
    .catch((error) => {
      if (!(error instanceof NoFrameworkError)) throw error;
    });

  if (!project || !(await docs.detect!(project))) {
    console.log(setup.trim());
    return;
  }

  const out = [
    (guide ? guides[guide] : overview)
      .trim()
      .replaceAll('{framework}', project.framework)
      .replaceAll('{build}', `${project.packageManager} run build`)
      // a table row of its own
      .replace(
        /^.*\{home-templates\}.*$/m,
        home
          .options!.template.choices.map((choice) => `| \`${choice.value}\` | ${choice.hint} |`)
          .join('\n'),
      ),
  ];
  if (guide === 'features') out.push(await listFeatures(project));
  if (guide === 'write') out.push(syntax(project.framework));
  out.push(describe(project));
  const hints = await findHints(project);
  if (hints.length > 0) out.push(`## Hints\n\n${hints.map((hint) => `- ${hint}`).join('\n')}`);

  console.log(out.join('\n\n'));
}

/** the page of the docs on Markdown, as a reader of the framework sees it */
function syntax(framework: Project['framework']) {
  const page = markdown
    .replace(/^---\n[\s\S]*?\n---\n+(import .*\n+)*/, '')
    // resolve `<show>`, except in code blocks
    .replace(
      /^(`{3,})[\s\S]*?^\1$|^<show when=\{props\.framework ([!=])== '([\w-]+)'\}>\n([\s\S]*?)^<\/show>\n\n?/gm,
      (match, fence, operator, name, content) =>
        fence ? match : (framework === name) === (operator === '=') ? content.trim() + '\n\n' : '',
    )
    .replaceAll('](/docs/markdown/', `](/docs/${framework}/markdown/`);
  return `# Markdown Syntax\n\nLinks are relative to https://fumadocs.dev, and \`.md\` at the end of a page gives its Markdown.\n\n${page.trim()}`;
}

const favicons: Record<Project['framework'], string> = {
  next: 'at `app/icon.svg`, Next.js links it',
  'react-router': 'at `public/favicon.ico`',
  'tanstack-start': 'in `public/`, linked from `links` of `head` in `src/routes/__root.tsx`',
  waku: 'in `public/`, linked with `<link rel="icon">` in the `<head>` of `src/pages/_root.tsx`',
  astro: 'at `public/favicon.svg`',
};

function describe({ framework, static: isStatic, packageManager, baseDir, source }: Project) {
  const lines = [
    `- Framework: ${framework}${isStatic ? ', static output' : ''}`,
    `- Package manager: ${packageManager}`,
    `- Content directory: \`${source.dir}\`, served at \`${source.baseUrl}\``,
    `- The favicon goes ${favicons[framework]}`,
  ];
  if (baseDir)
    lines.push(
      `- App code is in \`${baseDir}/\`: \`lib/shared.ts\` is \`${baseDir}/lib/shared.ts\``,
    );

  return `## Project\n\n${lines.join('\n')}`;
}

async function listFeatures(project: Project) {
  const lines: string[] = [];
  for (const feature of optional) {
    try {
      assertSupported(feature, project);
    } catch (e) {
      lines.push(`- ${(e as Error).message}`);
      continue;
    }

    let command = `${cli} feature ${feature.id}`;
    for (const [key, option] of Object.entries(feature.options ?? {})) {
      if ('choices' in option)
        command += ` --${key} <${option.choices.map((choice) => choice.value).join('|')}>`;
      else if ('placeholder' in option) command += ` [--${key} <${option.placeholder}>]`;
      else command += ` [--${key}]`;
    }
    const done = (await feature.detect?.(project)) ? ', already set up' : '';
    lines.push(`- \`${feature.id}\`: ${feature.description}${done}\n  \`${command}\``);
  }

  return `## Available Features\n\n${lines.join('\n')}`;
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
const pageChecks: { test: (content: string) => boolean; hint: (pages: string) => string }[] = [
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
    hint: (pages) =>
      `Has a hand-written table of types: ${pages}. When its rows are the fields of a TypeScript type, generate the table with \`<auto-type-table>\`, set up by \`${cli} feature type-table\`.`,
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

/** common mistakes that pass the build, found by reading the project */
async function findHints(project: Project): Promise<string[]> {
  const { cwd, baseDir, source } = project;
  const hints: string[] = [];
  const code = (items: Iterable<string>) => Array.from(items, (item) => `\`${item}\``).join(', ');

  const sharedFile = path.join(baseDir, 'lib/shared.ts');
  const shared = await fs.readFile(path.join(cwd, sharedFile), 'utf-8').catch(() => '');
  const templateName = /appName = '(My App|Astro|React Router|Tanstack Start|Waku)'/.exec(shared);
  if (templateName) hints.push(`\`${sharedFile}\` still names the site "${templateName[1]}".`);
  const repo = /user:\s*['"]([^'"]+)['"],\s*repo:\s*['"]([^'"]+)['"]/.exec(shared);
  if (/user:\s*'fuma-nama'/.test(shared))
    hints.push(
      `\`gitConfig\` in \`${sharedFile}\` still points to the repository of Fumadocs: the navbar links to it, and so do the links to edit a page.`,
    );
  else if (repo) {
    const name = `${repo[1]}/${repo[2]}`;
    const remotes = await x('git', ['remote', '-v'], { nodeOptions: { cwd } }).then(
      (result) => result.stdout,
      () => '',
    );
    const routes = path.join(cwd, baseDir, project.info.routesDir);
    const entries = remotes.toLowerCase().includes(name.toLowerCase())
      ? []
      : await fs.readdir(routes, { recursive: true, withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      const file = path.join(entry.parentPath, entry.name);
      if (!entry.isFile() || !/\.(tsx|astro)$/.test(entry.name)) continue;
      if (!(await fs.readFile(file, 'utf-8')).includes('/blob/')) continue;
      hints.push(
        `\`${path.relative(cwd, file)}\` links each page to "edit on GitHub" in \`${name}\`, but no git remote of this site points to that repository, so the links lead to missing files. Delete the \`githubUrl\` prop of the page, unless the site goes in that repository.`,
      );
      break;
    }
  }
  const homeFile = path.join(baseDir, 'components/home-page.tsx');
  const home = await fs.readFile(path.join(cwd, homeFile), 'utf-8').catch(() => '');
  if (/'Say (what|who)|'Name (the|another)|name: 'Product'/.test(home))
    hints.push(`\`${homeFile}\` still has its placeholder text, set the \`content\` at its top.`);

  const rootFile = path.join(baseDir, project.info.rootFile);
  const root = await fs.readFile(path.join(cwd, rootFile), 'utf-8').catch(() => '');
  // no metadata, or a `metadata` object written in the layout
  if (
    project.framework === 'next' &&
    !root.includes('metadataBase') &&
    (!root.includes('metadata') || /\bmetadata\b[^=\n]*=\s*\{/.test(root))
  )
    hints.push(
      `\`${rootFile}\` sets no \`metadataBase\`, so the Open Graph images of pages get a localhost URL outside Vercel. Set it to the URL of the site, read from an environment variable when the URL is not known yet.`,
    );

  const themeFile = path.join(baseDir, project.config.aliases.cssDir, 'theme.css');
  if (await exists(path.join(cwd, themeFile))) {
    if (/next\/font|fonts\.googleapis/.test(root))
      hints.push(
        `\`${rootFile}\` loads a font, while \`${themeFile}\` sets the typefaces of the site. Remove the font from \`${rootFile}\`.`,
      );
    const cssEntry = await findCssEntry(project);
    const css = cssEntry && (await fs.readFile(path.join(cwd, cssEntry), 'utf-8').catch(() => ''));
    if (css && !css.includes('theme.css'))
      hints.push(
        `\`${cssEntry}\` doesn't import \`${themeFile}\`, so the typefaces of the site are not applied. Import it after the other imports.`,
      );
  }

  const folders = new Map<string, Folder>();
  const failed = new Map<(typeof pageChecks)[number], string[]>();
  const entries = await fs
    .readdir(path.join(cwd, source.dir), { recursive: true, withFileTypes: true })
    .catch(() => []);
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
    hints.push(check.hint(code(pages.slice(0, 5)) + more));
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
    const hasIndex = !data.root && path.relative(path.join(cwd, source.dir), dir) !== '';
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
