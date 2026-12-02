import { asMarkdown } from 'fumadocs-core/server';
import { type Framework, frameworks } from '@/lib/framework';
import { docsSource, row, shell } from '../../markdown';
import { fine, heavy, Section } from '../../ui/story';
import { Stage } from '../../ui/stage';
import { command, copy } from '../../content';
import { pose } from './pose';
import { type Entry, Project, Starter, type Template, Templates } from './starter';

const { title } = copy.start;

const guide = '/docs/cli/create-fumadocs-app';

async function countFeatures() {
  const raw = await docsSource('/docs/cli');
  const table = raw.slice(raw.indexOf('### Features'), raw.indexOf('### Components'));
  const count = table.match(/^\| `[a-z]+` +\|/gm)?.length;
  if (!count) throw new Error('no features table in /docs/cli');
  return count;
}

async function readGuide() {
  const raw = await docsSource(guide);
  const table = raw.slice(raw.indexOf('### Templates'));
  const rows: { value: string; description: string }[] = [];
  for (const [, value, description] of table.matchAll(/^\| `([^`]+)` +\| ([^|]+?) +\|$/gm))
    rows.push({ value, description });
  if (rows.length === 0) throw new Error(`no templates in ${guide}`);
  return rows;
}

/** each template's file for a role, as `examples/<framework>` holds it */
const files: Record<string, Record<Framework, string>> = {
  'the docs layout': {
    next: 'app/docs/layout.tsx',
    'react-router': 'app/routes/docs.tsx',
    'tanstack-start': 'src/routes/docs/$.tsx',
    waku: 'src/pages/docs/_layout.tsx',
    astro: 'src/components/docs.tsx',
  },
  'the search API': {
    next: 'app/api/search/route.ts',
    'react-router': 'app/routes/search.ts',
    'tanstack-start': 'src/routes/api/search.ts',
    waku: 'src/pages/_api/api/search.ts',
    astro: 'src/pages/api/search.ts',
  },
  'for AI agents': {
    next: 'app/llms.txt/route.ts',
    'react-router': 'app/routes/llms.txt.ts',
    'tanstack-start': 'src/routes/llms[.]txt.ts',
    waku: 'src/pages/_api/llms.txt.ts',
    astro: 'src/pages/[...path].ts',
  },
};

/** the project `create-fumadocs-app` makes: the files in the deepest folder they share, then the first page */
function project(framework: Framework): Entry {
  const routes: Entry[] = [];
  for (const [role, paths] of Object.entries(files)) routes.push({ name: paths[framework], role });
  let folder = routes[0].name;
  while (!routes.every((entry) => entry.name.startsWith(folder)))
    folder = folder.slice(0, folder.lastIndexOf('/', folder.length - 2) + 1);
  for (const entry of routes) entry.name = entry.name.slice(folder.length);

  return {
    name: 'my-app/',
    children: [
      { name: folder, children: routes },
      { name: 'content/docs/', children: [{ name: 'index.mdx', role: 'your first page' }] },
    ],
  };
}

/** the project as `tree` prints it, for the Markdown */
function printTree(entry: Entry, prefix = '', lines: string[] = []): string[] {
  entry.children?.forEach((child, i) => {
    const last = i === entry.children!.length - 1;
    const name = `${prefix}${last ? '└── ' : '├── '}${child.name}`;
    lines.push(child.role ? `${name.padEnd(32)}${child.role}` : name);
    printTree(child, prefix + (last ? '    ' : '│   '), lines);
  });
  return lines;
}

export async function Start() {
  const [rows, features] = await Promise.all([readGuide(), countFeatures()]);

  const templates: Template[] = [];
  for (const framework of frameworks) {
    const row = rows.find((item) => item.description.startsWith(framework.name));
    if (!row) throw new Error(`no template for ${framework.name} in ${guide}`);
    templates.push({
      framework: framework.name,
      value: row.value,
      project: project(framework.value),
    });
  }

  if (asMarkdown()) {
    const tree = [templates[0].project.name, ...printTree(templates[0].project)].join('\n');
    return row(copy.start, shell(command), `\`\`\`txt\n${tree}\n\`\`\``);
  }

  return (
    <Templates>
      <Section
        id="start"
        title={title}
        metrics={[
          { value: rows.length, label: 'templates', href: `${guide}#templates` },
          { value: features, label: 'features to add', href: '/docs/cli#features' },
        ]}
        emblem={
          <>
            <defs>
              <clipPath id="emblem-start-risen">
                <rect width={104} height={64} />
              </clipPath>
            </defs>
            <circle
              cx={52}
              cy={56}
              r={34}
              fill="currentColor"
              clipPath="url(#emblem-start-risen)"
            />
            <path d="M85.05 64A34 34 0 0 1 18.95 64" {...heavy} />
            <path d="M4 64H100" {...fine} />
          </>
        }
        marks={{ under: 'my-app', sides: ['--template', '--yes'] }}
        closure={<Project command={command} templates={templates} />}
      >
        <Stage set="start">
          <Starter templates={templates} wide={pose.wide} tall={pose.tall} />
        </Stage>
      </Section>
    </Templates>
  );
}
