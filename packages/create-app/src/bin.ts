#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  cancel,
  confirm,
  group,
  intro,
  log,
  multiselect,
  note,
  outro,
  select,
  spinner,
  text,
} from '@clack/prompts';
import { styleText } from 'node:util';
import { getPackageManager, managers, type PackageManager } from './auto-install';
import { create, type Template, type TemplatePlugin } from './index';
import { isCI, templates } from './constants';
import { isInGitRepository } from './utils';
import { cac } from 'cac';
import { feature } from './plugins/feature';
import { ai, type AIProvider } from '@fumadocs/cli/features/ai';
import { factory } from '@fumadocs/cli/features/factory';
import { lint } from '@fumadocs/cli/features/lint';
import { og } from '@fumadocs/cli/features/og';
import { search, type SearchProvider } from '@fumadocs/cli/features/search';

// without a terminal, a spinner prints every frame, Clack's accessible mode prints plain lines instead
if (!process.stdout.isTTY) process.env.ACCESSIBLE ??= '1';

const linters = ['eslint', 'oxlint', 'biome'] as const;
const searchProviders = [
  'orama',
  'orama-cloud',
  'algolia',
  'meilisearch',
  'typesense',
  'mixedbread',
] as const;
const ogImages = ['next-og', 'takumi'] as const;
const aiChats = ['openrouter', 'llmgateway', 'inkeep'] as const;
const templateNames = templates.map((item) => item.value);

type Feature = 'lint' | 'search' | 'ai' | 'factory' | 'og' | 'src';

interface CliOptions {
  src?: boolean;
  install?: boolean;
  git: boolean;
  yes?: boolean;
  linter?: (typeof linters)[number];
  search?: SearchProvider | 'orama';
  ogImage?: (typeof ogImages)[number];
  aiChat?: AIProvider;
  factory?: string;
  template?: Template;
  pm: PackageManager;
}

const cli = cac('create-fumadocs-app');

cli
  .command('[name]', 'create a Fumadocs app, [name] is the project name')
  .option('--src', '(Next.js only) enable `src/` directory')
  .option('--install', 'install packages automatically')
  .option('--no-git', 'disable auto Git repository initialization')
  .option('-y, --yes', 'skip prompts and use defaults for unspecified options')
  .option(
    '--linter <name>',
    `configure a linter/formatter, ESLint is currently Next.js only. (${linters.join(', ')})`,
  )
  .option('--search <name>', `configure a search solution (${searchProviders.join(', ')})`)
  .option('--og-image <name>', `configure OG image generation (${ogImages.join(', ')})`)
  .option('--ai-chat <name>', `configure AI chat (${aiChats.join(', ')})`)
  .option(
    `--factory <${factory.options.model.placeholder}>`,
    `set up ${factory.title} in GitHub Actions with a model of AI Gateway`,
  )
  .option('--template <name>', `choose a template (${templateNames.join(', ')})`)
  .option('--pm <name>', `choose a package manager (${managers.join(', ')})`, {
    default: getPackageManager(),
  })
  .action(main);

/** templates without a server at runtime */
const isStatic = (template: Template) =>
  template === 'astro' || template === '+next+fuma-docs-mdx+static' || template.endsWith('-spa');

function checkOption(name: string, value: string | undefined, choices: readonly string[]) {
  if (value !== undefined && !choices.includes(value))
    throw new Error(`invalid value for --${name}: ${value}, expected: ${choices.join(', ')}`);
}

async function main(defaultName: string | undefined, config: CliOptions): Promise<void> {
  checkOption('linter', config.linter, linters);
  checkOption('search', config.search, searchProviders);
  checkOption('og-image', config.ogImage, ogImages);
  checkOption('ai-chat', config.aiChat, aiChats);
  // cac parses values like '' and '0' as numbers
  const invalid =
    config.factory !== undefined && factory.options.model.validate(String(config.factory));
  if (invalid) throw new Error(`invalid value for --factory: ${invalid}`);
  checkOption('template', config.template, templateNames);
  checkOption('pm', config.pm, managers);
  const skipPrompts = isCI || config.yes === true;
  intro(styleText(['bgCyan', 'black'], ' Create Fumadocs App '));

  const picked = (results: { features?: Feature[] }, item: Feature) =>
    results.features?.includes(item) === true;

  const options = await group(
    {
      name: async () => {
        if (defaultName) return defaultName;
        if (skipPrompts) return 'untitled';

        return text({
          message: 'Project name',
          placeholder: 'my-app',
          defaultValue: 'my-app',
        });
      },
      template: async () => {
        if (config.template) return config.template;
        if (skipPrompts) return '+next+fuma-docs-mdx';

        return select<Template>({
          message: 'Template',
          initialValue: '+next+fuma-docs-mdx',
          options: templates,
        });
      },
      features: async ({ results }: { results: { template?: Template } }) => {
        if (skipPrompts) return [];
        const next = results.template!.startsWith('+next');
        const choices: { value: Feature; label: string; hint?: string }[] = [];
        if (config.linter === undefined)
          choices.push({
            value: 'lint',
            label: 'Linter',
            hint: next ? 'ESLint, Biome or Oxlint' : 'Biome or Oxlint',
          });
        if (config.search === undefined)
          choices.push({
            value: 'search',
            label: 'Search service',
            hint: 'Orama Cloud, Algolia and more',
          });
        if (config.aiChat === undefined && !isStatic(results.template!))
          choices.push({ value: 'ai', label: 'AI chat' });
        if (config.factory === undefined)
          choices.push({
            value: 'factory',
            label: factory.title,
            hint: 'AI agent that updates your docs',
          });
        if (next && config.ogImage === undefined)
          choices.push({ value: 'og', label: 'Takumi for OG images', hint: 'instead of next/og' });
        if (next && config.src === undefined)
          choices.push({ value: 'src', label: '`src/` directory' });
        if (choices.length === 0) return [];

        return multiselect<Feature>({
          message: 'Features to add',
          options: choices,
          required: false,
        });
      },
      src: async ({ results }: { results: { features?: Feature[] } }) =>
        config.src ?? picked(results, 'src'),
      lint: async ({ results }: { results: { template?: Template; features?: Feature[] } }) => {
        if (config.linter !== undefined) return config.linter;
        if (!picked(results, 'lint')) return 'disabled';

        return select({
          message: 'Linter',
          options: [
            ...(results.template!.startsWith('+next')
              ? [{ value: 'eslint', label: 'ESLint' }]
              : []),
            { value: 'biome', label: 'Biome' },
            { value: 'oxlint', label: 'Oxlint' },
          ],
        });
      },
      search: async ({ results }: { results: { template?: Template; features?: Feature[] } }) => {
        if (config.search !== undefined) return config.search;
        if (!picked(results, 'search')) return 'orama';

        return select({
          message: 'Search service',
          options: [
            { value: 'orama-cloud', label: 'Orama Cloud', hint: 'signup needed' },
            { value: 'algolia', label: 'Algolia', hint: 'signup needed' },
            { value: 'meilisearch', label: 'Meilisearch', hint: 'self-hosted or cloud' },
            { value: 'typesense', label: 'Typesense', hint: 'self-hosted or cloud' },
            // searches on a server
            ...(isStatic(results.template!)
              ? []
              : [{ value: 'mixedbread', label: 'Mixedbread', hint: 'AI search, signup needed' }]),
          ],
        });
      },
      ogImage: async ({ results }: { results: { template?: Template; features?: Feature[] } }) => {
        if (config.ogImage !== undefined) return config.ogImage;
        if (!results.template!.startsWith('+next')) return 'takumi';
        return picked(results, 'og') ? 'takumi' : 'next/og';
      },
      aiChat: async ({ results }: { results: { features?: Feature[] } }) => {
        if (config.aiChat !== undefined) return config.aiChat;
        if (!picked(results, 'ai')) return false;

        return select<AIProvider>({
          message: 'AI chat',
          options: [
            { value: 'openrouter', label: 'AI SDK', hint: 'OpenRouter by default' },
            {
              value: 'llmgateway',
              label: 'LLMGateway',
              hint: 'open-source LLM gateway, API key required',
            },
            { value: 'inkeep', label: 'Inkeep AI', hint: 'API key required' },
          ],
        });
      },
      factory: async ({ results }: { results: { features?: Feature[] } }) =>
        config.factory !== undefined || picked(results, 'factory'),
      factoryModel: async ({ results }: { results: { factory?: boolean } }) => {
        if (!results.factory) return;
        if (config.factory !== undefined) return String(config.factory);

        const { model } = factory.options;
        return text({
          message: model.message,
          placeholder: model.placeholder,
          validate: (value) => model.validate(value ?? ''),
        });
      },
      installDeps: async () => {
        if (config.install !== undefined) return config.install;
        if (skipPrompts) return false;

        return confirm({ message: `Install packages with ${config.pm}?` });
      },
    },
    {
      onCancel: () => {
        cancel('Cancelled.');
        process.exit(0);
      },
    },
  );

  const projectName = options.name.toLowerCase().replace(/\s+/g, '-');
  const src = options.src && options.template.startsWith('+next');
  if (options.aiChat && isStatic(options.template)) {
    log.warn('AI chat needs a server and the template is static, so it is skipped.', {
      output: process.stderr,
    });
    options.aiChat = false;
  }
  if (options.ogImage === 'next-og' && !options.template.startsWith('+next')) {
    log.warn('next/og is only available on Next.js, so the template uses Takumi.', {
      output: process.stderr,
    });
  }

  // its workflow is at the root of the repository
  if (options.factory && !config.git && !(await isInGitRepository(projectName)))
    throw new Error(
      '--factory needs the project in a Git repository, remove --no-git or create it in a repository.',
    );

  await checkDir(projectName, skipPrompts);

  const info = spinner();
  info.start('Generating project');
  const plugins: TemplatePlugin[] = [];

  if (src) {
    const { nextUseSrc } = await import('./plugins/next-use-src');
    plugins.push(nextUseSrc());
  }

  if (options.search !== 'orama') plugins.push(feature(search, { provider: options.search }));
  if (options.lint !== 'disabled') plugins.push(feature(lint, { linter: options.lint }));
  if (options.ogImage === 'takumi' && options.template.startsWith('+next'))
    plugins.push(feature(og, { engine: 'takumi' }));
  if (options.aiChat) plugins.push(feature(ai, { provider: options.aiChat }));
  if (options.factory)
    plugins.push(feature(factory, { workflow: true, model: options.factoryModel }));

  const { installed, notes } = await create({
    packageManager: config.pm,
    template: options.template,
    outputDir: projectName,
    installDeps: options.installDeps,
    initializeGit: config.git,
    plugins,
    log: (message) => {
      info.message(message);
    },
  });

  if (options.installDeps && !installed)
    info.error(`Project generated, but \`${config.pm} install\` failed`);
  else info.stop('Project generated');

  const run = config.pm === 'npm' || config.pm === 'bun' ? `${config.pm} run` : config.pm;
  const { appDir } = templates.find((item) => item.value === options.template)!;
  const commands = [`cd ${projectName}`];
  if (!installed) commands.push(`${config.pm} install`);
  commands.push(`${run} dev`);
  note(
    [
      commands.map((command) => styleText('cyan', command)).join('\n'),
      `Set your site name and GitHub repository in ${styleText('cyan', path.posix.join(src ? 'src' : appDir, 'lib/shared.ts'))}.`,
      ...notes,
      styleText('dim', 'AGENTS.md links the Fumadocs docs for AI agents.'),
    ].join('\n\n'),
    'Next steps',
  );
  outro('Done');
  process.exit(0);
}

/** a folder with only `.git` counts as empty, like a clone of a new repository */
async function checkDir(outputDir: string, skipPrompts: boolean) {
  const files = (await fs.readdir(outputDir).catch(() => [])).filter((file) => file !== '.git');
  if (files.length === 0) return;
  if (skipPrompts) {
    cancel(`directory ${outputDir} already exists and is not empty.`);
    process.exit(1);
  }
  const del = await confirm({
    message: `${outputDir} has files. Delete them (keeps .git) and continue?`,
    initialValue: false,
  });
  // create() writes its own package.json and README.md, so it never runs among the user's files
  if (del !== true) {
    cancel('Cancelled.');
    process.exit(0);
  }

  const info = spinner();
  info.start(`Deleting files in ${outputDir}`);

  await Promise.all(
    files.map((file) => fs.rm(path.join(outputDir, file), { recursive: true, force: true })),
  );

  info.stop(`Deleted files in ${outputDir}`);
}

cli.help();

try {
  cli.parse(process.argv, { run: false });
  await cli.runMatchedCommand();
} catch (e) {
  console.error(styleText('red', e instanceof Error ? e.message : String(e)));
  process.exit(1);
}
