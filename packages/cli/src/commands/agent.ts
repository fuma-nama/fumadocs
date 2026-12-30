import fs from 'node:fs/promises';
import path from 'node:path';
import { x } from 'tinyexec';
import { loadConfig } from '@/config';
import { loadProject, type Project } from '@/project';
import { fillGuide, findHints, getGuide, type GuideValues } from '@/agent';
import { assertSupported } from '@/features';
import { findCssEntry } from '@/features/utils';
import { features } from '@/features/all';
import { home } from '@/features/home';
import { exists } from '@/utils/fs';
import overview from '@/guides/index.md?raw';
import setup from '@/guides/setup.md?raw';
import design from '@/guides/design.md?raw';
import configure from '@/guides/features.md?raw';
import { NoFrameworkError } from './shared';

const guides = ['plan', 'write', 'design', 'features'];
const cli = 'npx @fumadocs/cli@latest';
const [docs, ...optional] = features;

/** print a guide for AI agents, with facts and hints read from the project */
export async function agent(guide?: string, configFile = './cli.json') {
  if (guide !== undefined && !guides.includes(guide))
    throw new Error(`unknown guide: ${guide}, available: ${guides.join(', ')}`);

  const project = await loadConfig(configFile)
    .then((config) => loadProject(config))
    .catch((error) => {
      if (!(error instanceof NoFrameworkError)) throw error;
    });

  if (!project || !(await docs.detect!(project))) {
    console.log(setup.trim());
    return;
  }

  const { framework, baseDir, source } = project;
  const docsUrl = `https://fumadocs.dev/docs/${framework}`;
  const values: GuideValues = {
    framework,
    command: `${cli} agent`,
    build: `${project.packageManager} run build`,
    'type-table': `\`${cli} feature type-table\``,
    twoslash: `\`${cli} feature twoslash\``,
    screenshots: `\`${cli} feature screenshots\``,
    openapi: `${docsUrl}/integrations/openapi.md`,
    graphql: `${docsUrl}/integrations/graphql.md`,
    asyncapi: `${docsUrl}/integrations/asyncapi.md`,
    internationalization: `${docsUrl}/internationalization.md`,
  };

  const out: string[] = [];
  if (guide === 'plan' || guide === 'write') out.push(getGuide(guide, values));
  else if (guide === 'design')
    out.push(
      fillGuide(design, {
        ...values,
        'home-templates': home
          .options!.template.choices.map((choice) => `\`${choice.value}\` | ${choice.hint}`)
          .join(' |\n| '),
      }),
    );
  else if (guide === 'features')
    out.push(fillGuide(configure, values), await listFeatures(project));
  else out.push(fillGuide(overview, values));

  out.push(await describe(project));
  const hints = [
    ...(await findAppHints(project)),
    ...(await findHints({
      cwd: project.cwd,
      contentDirs: [source.dir],
      srcDir: baseDir,
      typeTable: values['type-table'],
    })),
  ];
  if (hints.length > 0) out.push(`## Hints\n\n${hints.map((hint) => `- ${hint}`).join('\n')}`);

  console.log(out.join('\n\n'));
}

const favicons: Record<Project['framework'], string> = {
  next: 'at `app/icon.svg`, Next.js links it',
  'react-router': 'at `public/favicon.ico`',
  'tanstack-start': 'in `public/`, linked from `links` of `head` in `src/routes/__root.tsx`',
  waku: 'in `public/`, linked with `<link rel="icon">` in the `<head>` of `src/pages/_root.tsx`',
  astro: 'at `public/favicon.svg`',
};

async function describe(project: Project) {
  const { framework, packageManager, cwd, baseDir, source, info } = project;
  const has = (file: string) => exists(path.join(cwd, baseDir, file));
  const lines = [
    `- Framework: ${framework}${project.static ? ', static output' : ''}`,
    `- Package manager: ${packageManager}`,
    `- Content directory: \`${source.dir}\`, served at \`${source.baseUrl}\``,
  ];
  // the root file is generated on some sites
  if (!favicons[framework].includes(info.rootFile) || (await has(info.rootFile)))
    lines.push(`- The favicon goes ${favicons[framework]}`);
  if (baseDir && (await has('lib/shared.ts')))
    lines.push(
      `- App code is in \`${baseDir}/\`: \`lib/shared.ts\` is \`${baseDir}/lib/shared.ts\``,
    );
  else if (baseDir) lines.push(`- App code is in \`${baseDir}/\``);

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

/** mistakes in the code of the app that pass the build */
async function findAppHints(project: Project): Promise<string[]> {
  const { cwd, baseDir } = project;
  const hints: string[] = [];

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

  return hints;
}
