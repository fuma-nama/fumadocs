import fs from 'node:fs/promises';
import path from 'node:path';
import { loadConfig } from '@/config';
import { loadProject, type Project } from '@/project';
import { fillGuide, findHints, getGuide, type GuideValues } from '@/agent';
import { assertSupported } from '@/features';
import { features } from '@/features/all';
import { home } from '@/features/home';
import overview from '@/guides/index.md?raw';
import setup from '@/guides/setup.md?raw';
import design from '@/guides/design.md?raw';
import configure from '@/guides/features.md?raw';
import { NoFrameworkError } from './shared';

const guides = ['plan', 'write', 'design', 'features'];
const cli = 'npx @fumadocs/cli@latest';
const [docs, ...optional] = features;

/** print a guide for AI agents, or the list of them with what is left to do in the project */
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

  const { framework } = project;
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

  out.push(describe(project));
  if (!guide) out.push(await leftToDo(project));

  console.log(out.join('\n\n'));
}

async function leftToDo({ cwd, source, baseDir }: Project): Promise<string> {
  const hints = await findHints({ cwd, contentDir: source.dir, srcDir: baseDir });
  const sharedFile = path.join(baseDir, 'lib/shared.ts');
  const shared = await fs.readFile(path.join(cwd, sharedFile), 'utf-8').catch(() => '');
  if (shared.includes("user: 'fuma-nama'"))
    hints.push(
      `\`gitConfig\` in \`${sharedFile}\` still points to the repository of Fumadocs. Set it to yours, and \`appName\` to the name of the site.`,
    );
  return `## Left to Do\n\n${hints.length > 0 ? `- ${hints.join('\n- ')}` : 'Nothing found.'}`;
}

const favicons: Record<Project['framework'], string> = {
  next: 'at `app/icon.svg`, Next.js links it',
  'react-router': 'at `public/favicon.ico`',
  'tanstack-start': 'in `public/`, linked from `links` of `head` in `src/routes/__root.tsx`',
  waku: 'in `public/`, linked with `<link rel="icon">` in the `<head>` of the site',
  astro: 'at `public/favicon.svg`',
};

function describe({ framework, static: isStatic, packageManager, baseDir, source }: Project) {
  const lines = [
    `- Framework: ${framework}${isStatic ? ', static output' : ''}`,
    `- Package manager: ${packageManager}`,
    `- Content directory: \`${source.dir}\`, served at \`${source.baseUrl}\``,
    `- The favicon goes ${favicons[framework]}`,
  ];
  if (baseDir) lines.push(`- App code is in \`${baseDir}/\`, where the paths of the guides start`);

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
