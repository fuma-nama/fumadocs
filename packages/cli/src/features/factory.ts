import fs from 'node:fs/promises';
import path from 'node:path';
import type { ResolvedCommand } from 'package-manager-detector';
import { resolveCommand } from 'package-manager-detector/commands';
import { xSync } from 'tinyexec';
import type { Feature } from '@/features';
import type { PackageManager, Project } from '@/project';
import { getAgent } from '@/project/package-manager';
import { ignoreMissing } from '@/utils/fs';
import { findSource, posix } from './utils';

// a type, not an interface: only types are assignable to the `Record` of `AnyFeature`
type Options = {
  /** whether GitHub Actions runs it */
  workflow: boolean;
  /** an AI Gateway model id, the workflow needs one */
  model?: string;
};

const guide = 'https://fumadocs.dev/docs/cli/factory';

const quote = (value: string) => `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

/** an export of a loader named `name`, or `getSource()` that creates one on demand */
const loaderExport = (name = '\\w+') =>
  new RegExp(
    `^export (?:const (${name})\\b[^=]*= loader[<(]|(?:async )?function (getSource)\\b)`,
    'm',
  );

/** @param sourceFile - the module of the loader, relative to the site */
const sourceOf = (sourceFile: string, ref: string) => ({
  imports: `import { ${ref} } from ${quote(`./${sourceFile.replace(/\.tsx?$/, '')}`)};`,
  source: ref === 'source' ? ref : `source: ${ref}`,
});

const pressSourceOf = (framework: Project['framework']) => ({
  imports: `import { getLoader } from '${framework === 'astro' ? '@fumapress/astro/config' : 'fumapress'}';
import press from './press.config';`,
  source: 'source: () => getLoader(press)',
});

const config = (
  { imports, source }: ReturnType<typeof sourceOf>,
  include: string[],
  model?: string,
  check?: string,
) => `import { defineConfig } from '@fumadocs/factory';
${imports}

export default defineConfig({
  // the pages of your docs
  ${source},
${model ? `  model: ${quote(model)},\n` : ''}  // what the agent can edit, relative to the root of the repository
  include: [${include.map(quote).join(', ')}],
${check ? `  // commands that have to pass\n  checks: [${quote(check)}],\n` : ''}});
`;

/** for the content of the site, without the plugins of its framework */
function viteConfig({ framework, fumapress, source }: Project, sourceFile: string): string {
  if (framework === 'astro')
    return `import { sync } from 'astro';
import { getViteConfig } from 'astro/config';

// the content that \`astro dev\` reads
const astro = { cacheDir: './.astro', logLevel: 'silent' } as const;
await sync(astro);

export default getViteConfig({}, astro);
`;
  // its plugin knows this server, and has the content of the site
  if (fumapress) return "export { default } from './vite.config';\n";
  return `${source.collections ? "import { fumadocsMdx } from 'fumadocs-mdx/vite';\n" : ''}import { defineConfig } from 'vite';

// loads \`factory.config.ts\`, add the plugins that \`${sourceFile}\` needs
export default defineConfig({
${source.collections ? '  plugins: [fumadocsMdx()],\n' : ''}  resolve: { tsconfigPaths: true },
});
`;
}

/** what adds a package manager that isn't in Node.js or Corepack */
const managers: Partial<Record<PackageManager, string>> = {
  npm: '',
  pnpm: '',
  yarn: '',
  bun: 'npm install -g bun && ',
  deno: 'npm install -g deno && ',
};

const line = ({ command, args }: ResolvedCommand) => [command, ...args].join(' ');

// the same for each docs site, the workflow finds them
const workflow = (install: string, branch: string) => `name: Fumadocs Factory

on:
  push:
    branches: [${JSON.stringify(branch)}]
    # these don't change what the docs say about the code
    paths-ignore: ['**.md', '**.mdx', '**.lock', '**-lock.*', '**/package.json']
  issues:
    types: [labeled]
  issue_comment:
    types: [created]
  pull_request_review:
    types: [submitted]
  pull_request_review_comment:
    types: [created]
  # upgrades Fumadocs
  schedule:
    - cron: '0 6 * * 1'
  repository_dispatch:
    types: [docs-factory]
  workflow_dispatch:
    inputs:
      since:
        description: Update the docs for the changes since this commit
        type: string
      issue:
        description: Work on this issue
        type: number
      upgrade:
        description: Upgrade Fumadocs
        type: boolean

permissions:
  contents: write
  issues: write
  pull-requests: write

jobs:
  factory:
    uses: fuma-nama/fumadocs/.github/workflows/factory.yml@main
    with:
      install: ${install}
    secrets:
      AI_GATEWAY_API_KEY: \${{ secrets.AI_GATEWAY_API_KEY }}
`;

function git(cwd: string, ...args: string[]): string {
  return xSync('git', args, { nodeOptions: { cwd } }).stdout.trim();
}

// no network: `git clone` records the default branch of origin, and so does `git fetch` since Git 2.48.
// A repository from `git init` only has the branch it's on.
function defaultBranch(cwd: string): string {
  const remote = git(cwd, 'symbolic-ref', '--quiet', '--short', 'refs/remotes/origin/HEAD');
  return (
    remote.replace(/^origin\//, '') ||
    git(cwd, 'symbolic-ref', '--quiet', '--short', 'HEAD') ||
    'main'
  );
}

export const factory = {
  id: 'factory',
  title: 'Fumadocs Factory',
  description: 'an AI agent that updates your docs when the code changes',
  options: {
    workflow: {
      message: 'Add a workflow that runs it in GitHub Actions?',
      initialValue: true,
    },
    model: {
      message: 'Which model should it use? See https://vercel.com/ai-gateway/models',
      placeholder: 'provider/model',
      validate: (value) =>
        /^[\w.-]+\/[\w.:-]+$/.test(value) ? undefined : 'expected an id like provider/model',
      when: ({ workflow }) => workflow === true,
    },
  },
  supports: ({ cwd, packageManager, detectedPackageManager }) => {
    if (!git(cwd, 'rev-parse', '--show-toplevel'))
      return 'Factory needs the project in a git repository.';
    if (detectedPackageManager?.pnp)
      return "Factory needs `node_modules`, Yarn Plug'n'Play has none.";
    return (
      packageManager in managers ||
      `Factory works with npm, pnpm, Yarn, Bun and Deno, not with \`${packageManager}\`.`
    );
  },
  async apply(ctx, { workflow: withWorkflow, model }) {
    const { cwd, framework, fumapress, source, baseDir, packageManager, packageJson, i18n } =
      ctx.project;
    if (withWorkflow && !model) throw new Error('the workflow needs a `model`');
    const agent = getAgent(ctx.project);
    // Git resolves links, `cwd` can have some
    const dir = git(cwd, 'rev-parse', '--show-prefix').replace(/\/$/, '');
    // GitHub holds back the CI of pull requests that a workflow opens
    const check = ['types:check', 'typecheck', 'type-check'].find(
      (name) => packageJson.scripts?.[name],
    );
    const sourceFile = posix(
      (await findSource(cwd, '', loaderExport())) ?? path.join(baseDir, 'lib/source.ts'),
    );
    const content =
      (await fs.readFile(path.join(cwd, sourceFile), 'utf-8').catch(ignoreMissing)) ?? '';
    // the names of the templates, before other loaders of the module like one of a blog
    const exported = loaderExport('source').exec(content) ?? loaderExport().exec(content);
    await ctx.write(
      'factory.config.ts',
      config(
        fumapress
          ? pressSourceOf(framework)
          : sourceOf(sourceFile, exported?.[1] ?? exported?.[2] ?? 'source'),
        [fumapress ? 'content' : source.dir, path.posix.join(baseDir, 'components'), 'public'].map(
          (folder) => path.posix.join(dir, folder),
        ),
        model,
        check && line(resolveCommand(agent, 'run', [check])!),
      ),
    );
    await ctx.write('factory.vite.ts', viteConfig(ctx.project, sourceFile));
    ctx.addDependencies({ '@fumadocs/factory': null }, true);
    // Astro and Fumapress have their own
    if (framework !== 'astro' && !fumapress) ctx.addDependencies({ vite: null }, true);
    if (fumapress)
      ctx.note(
        'Update Fumapress if your version has no `getLoader()`, `factory.config.ts` needs it.',
      );
    if (i18n)
      ctx.note(
        `If your translations are generated, add them to \`ignore\` in \`factory.config.ts\`, like \`${path.posix.join(dir, source.dir)}/**/*.ja.mdx\`.`,
      );
    ctx.note(
      `Let the agent check and finish the setup: \`AI_GATEWAY_API_KEY=your-key npx --no @fumadocs/factory run --init${model ? '' : ' --model provider/model'}\`. See ${guide}.`,
    );
    if (!withWorkflow) return;
    const branch = defaultBranch(cwd);
    const install = managers[packageManager] + line(resolveCommand(agent, 'frozen', [])!);
    await ctx.write(
      path.join(git(cwd, 'rev-parse', '--show-cdup'), '.github/workflows/docs-factory.yml'),
      workflow(install, branch),
    );
    if (dir)
      ctx.note(
        'If the site imports workspace packages that need a build, set `build:` next to `install:` in `docs-factory.yml`. The command runs from the site directory.',
      );
    ctx.note(
      'Add an AI Gateway key to the secrets of the repository: `gh secret set AI_GATEWAY_API_KEY`.',
    );
    ctx.note(
      'Allow GitHub Actions to open pull requests: `gh api -X PUT repos/{owner}/{repo}/actions/permissions/workflow -F can_approve_pull_request_reviews=true`.',
    );
    ctx.note(`Commit the new files to \`${branch}\`, the branch that the workflow runs on.`);
  },
} satisfies Feature<Options>;
