#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  cancel,
  confirm,
  group,
  intro,
  isCancel,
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
  intro(styleText(['bgCyan', 'bold'], 'Create Fumadocs App'));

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
          message: 'Choose a template',
          initialValue: '+next+fuma-docs-mdx',
          options: templates,
        });
      },
      src: async ({ results }: { results: { template?: Template } }) => {
        if (config.src !== undefined) return config.src;
        if (skipPrompts || !results.template?.startsWith('+next')) return false;

        return confirm({
          message: 'Use `/src` directory?',
          initialValue: false,
        });
      },
      lint: async ({ results }: { results: { template?: Template } }) => {
        if (config.linter !== undefined) return config.linter;
        if (skipPrompts) return 'disabled';

        return select({
          message: 'Configure linter?',
          options: results.template?.startsWith('+next')
            ? [
                {
                  value: 'disabled',
                  label: 'Disabled',
                },
                {
                  value: 'eslint',
                  label: 'ESLint',
                },
                {
                  value: 'biome',
                  label: 'Biome',
                },
                {
                  value: 'oxlint',
                  label: 'Oxlint',
                },
              ]
            : [
                {
                  value: 'disabled',
                  label: 'Disabled',
                },
                {
                  value: 'biome',
                  label: 'Biome',
                },
                {
                  value: 'oxlint',
                  label: 'Oxlint',
                },
              ],
        });
      },
      search: async ({ results }: { results: { template?: Template } }) => {
        if (config.search !== undefined) return config.search;
        if (skipPrompts) return 'orama';

        return select({
          message: 'Choose a search solution?',
          options: [
            {
              value: 'orama',
              label: 'Default',
              hint: 'local search powered by ZBSearch, recommended',
            },
            {
              value: 'orama-cloud',
              label: 'Orama Cloud',
              hint: '3rd party search solution, signup needed',
            },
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
      ogImage: async ({ results }: { results: { template?: Template } }) => {
        if (config.ogImage !== undefined) return config.ogImage;
        if (!results.template?.startsWith('+next')) return 'takumi';
        if (skipPrompts) return 'next/og';

        return select({
          message: 'Configure Open Graph Image generation?',
          options: [
            {
              value: 'next/og',
              label: 'next/og',
              hint: 'Next.js built-in solution',
            },
            {
              value: 'takumi',
              label: 'Takumi',
              hint: 'Output WebP format, framework-agnostic',
            },
          ],
        });
      },
      aiChat: async ({ results }: { results: { template?: Template } }) => {
        if (config.aiChat !== undefined) return config.aiChat;
        if (skipPrompts || isStatic(results.template!)) return false;

        return select<false | 'openrouter' | 'llmgateway' | 'inkeep'>({
          message: 'Configure AI Chat?',
          options: [
            {
              value: false,
              label: 'No',
            },
            {
              value: 'openrouter',
              label: 'AI SDK',
              hint: 'default to OpenRouter',
            },
            {
              value: 'llmgateway',
              label: 'LLMGateway',
              hint: 'open-source LLM gateway, API key required',
            },
            {
              value: 'inkeep',
              label: 'Inkeep AI',
              hint: 'API key required',
            },
          ],
        });
      },
      factory: async () => {
        if (config.factory !== undefined) return true;
        if (skipPrompts) return false;

        return confirm({
          message: `Set up ${factory.title}? It's an AI agent that updates your docs in GitHub Actions.`,
          initialValue: false,
        });
      },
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

        return confirm({
          message: `Do you want to install packages automatically? (detected as ${config.pm})`,
        });
      },
    },
    {
      onCancel: () => {
        cancel('Installation Stopped.');
        process.exit(0);
      },
    },
  );

  const projectName = options.name.toLowerCase().replace(/\s/, '-');
  if (options.aiChat && isStatic(options.template)) {
    console.warn(
      styleText('yellow', 'AI Chat needs a server, the template is static, skipping it.'),
    );
    options.aiChat = false;
  }
  if (options.ogImage === 'next-og' && !options.template.startsWith('+next')) {
    console.warn(
      styleText(
        'yellow',
        'next/og is only available on Next.js, the template uses Takumi instead.',
      ),
    );
  }

  // its workflow is at the root of the repository
  if (options.factory && !config.git && !(await isInGitRepository(projectName)))
    throw new Error(
      '--factory needs the project in a Git repository, remove --no-git or create it in a repository.',
    );

  if (!isCI) await checkDir(projectName, skipPrompts);

  const info = spinner();
  info.start(`Generating Project`);
  const plugins: TemplatePlugin[] = [];

  if (options.src) {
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

  const { notes } = await create({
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

  info.stop('Project Generated');
  if (notes.length > 0) note(notes.join('\n\n'), 'What is Next?');

  outro(styleText(['bgGreen', 'bold'], 'Done'));

  console.log(styleText('bold', '\nOpen the project'));
  console.log(styleText('cyan', `cd ${projectName}`));

  console.log(styleText('bold', '\nRun Development Server'));
  if (config.pm === 'npm' || config.pm === 'bun') {
    console.log(styleText('cyan', `${config.pm} run dev`));
  } else {
    console.log(styleText('cyan', `${config.pm} dev`));
  }
  const { appDir } = templates.find((item) => item.value === options.template)!;
  console.log(styleText('bold', '\nSet your site name and GitHub repository'));
  console.log(styleText('cyan', path.posix.join(options.src ? 'src' : appDir, 'lib/shared.ts')));

  console.log(styleText('bold', '\nYou can now open the project and start writing documents'));
  console.log(styleText('dim', 'AGENTS.md links the Fumadocs docs for AI agents'));

  process.exit(0);
}

async function checkDir(outputDir: string, skipPrompts: boolean) {
  const destDir = await fs.readdir(outputDir).catch(() => null);
  if (!destDir || destDir.length === 0) return;
  if (skipPrompts) {
    cancel(`directory ${outputDir} already exists and is not empty.`);
    process.exit(1);
  }
  const del = await confirm({
    message: `directory ${outputDir} already exists, do you want to delete its files?`,
  });

  if (isCancel(del)) {
    cancel();
    process.exit(1);
  }

  if (!del) return;

  const info = spinner();
  info.start(`Deleting files in ${outputDir}`);

  await Promise.all(
    destDir.map((item) => {
      return fs.rm(path.join(outputDir, item), {
        recursive: true,
        force: true,
      });
    }),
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
