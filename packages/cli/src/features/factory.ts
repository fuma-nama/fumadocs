import { existsSync } from 'node:fs';
import path from 'node:path';
import type { ResolvedCommand } from 'package-manager-detector';
import { resolveCommand } from 'package-manager-detector/commands';
import { xSync } from 'tinyexec';
import type { Feature } from '@/features';
import type { PackageManager, Project } from '@/project';
import { sourceRef } from './utils';

// a type, not an interface: only types are assignable to the `Record` of `AnyFeature`
type Options = {
  /** whether GitHub Actions runs it */
  workflow: boolean;
  /** an AI Gateway model id, the workflow needs one */
  model?: string;
};

const guide = 'https://fumadocs.dev/docs/cli/factory';

const quote = (value: string) => `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

const config = (
  { source: { dynamic }, baseDir }: Project,
  include: string[],
  model?: string,
  check?: string,
) => {
  const { ref } = sourceRef(dynamic);
  return `import { defineConfig } from '@fumadocs/factory';
import { ${ref} } from ${quote(`./${path.posix.join(baseDir, 'lib/source')}`)};

export default defineConfig({
  // the pages of your docs
  ${dynamic ? `source: ${ref}` : ref},
${model ? `  model: ${quote(model)},\n` : ''}  // what the agent can edit, relative to the root of the repository
  include: [${include.map(quote).join(', ')}],
${check ? `  // commands that have to pass\n  checks: [${quote(check)}],\n` : ''}});
`;
};

/** for the content of the site, without the plugins of its framework */
const viteConfig = ({ framework, source }: Project) =>
  framework === 'astro'
    ? `import { sync } from 'astro';
import { getViteConfig } from 'astro/config';

// the content that \`astro dev\` reads
const astro = { cacheDir: './.astro', logLevel: 'silent' } as const;
await sync(astro);

export default getViteConfig({}, astro);
`
    : `${source.collections ? "import { fumadocsMdx } from 'fumadocs-mdx/vite';\n" : ''}import { defineConfig } from 'vite';

// loads \`factory.config.ts\`, add the plugins that your \`lib/source.ts\` needs
export default defineConfig({
${source.collections ? '  plugins: [fumadocsMdx()],\n' : ''}  resolve: { tsconfigPaths: true },
});
`;

/** what adds a package manager that isn't in Node.js or Corepack */
const managers: Partial<Record<PackageManager, string>> = {
  npm: '',
  pnpm: '',
  yarn: '',
  bun: 'npm install -g bun && ',
  deno: 'npm install -g deno && ',
};

const line = ({ command, args }: ResolvedCommand) => [command, ...args].join(' ');

function install(pm: PackageManager, dirs: string[]): string {
  const berry = pm === 'yarn' && dirs.some((dir) => existsSync(path.join(dir, '.yarnrc.yml')));
  return managers[pm] + line(resolveCommand(berry ? 'yarn@berry' : pm, 'frozen', [])!);
}

const workflow = (install: string, dir: string, branch: string) => `name: Fumadocs Factory

on:
  push:
    branches: [${JSON.stringify(branch)}]
    # these don't change what the docs say about the code
    paths-ignore: ['**.md', '**.mdx', '**.lock', '**-lock.*', '**/package.json']
  issues:
    types: [labeled]
  issue_comment:
    types: [created]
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
        type: string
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
${dir ? `      directory: ${JSON.stringify(dir)}\n` : ''}      install: ${install}
    secrets:
      AI_GATEWAY_API_KEY: \${{ secrets.AI_GATEWAY_API_KEY }}
`;

function git(cwd: string, ...args: string[]): string {
  return xSync('git', args, { timeout: 30_000, nodeOptions: { cwd } }).stdout.trim();
}

function defaultBranch(cwd: string): string {
  // a new clone doesn't know it before its first fetch
  const remote = /^ref: refs\/heads\/(\S+)/.exec(
    git(cwd, 'ls-remote', '--symref', 'origin', 'HEAD'),
  );
  return remote?.[1] ?? (git(cwd, 'symbolic-ref', '--quiet', '--short', 'HEAD') || 'main');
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
  supports: ({ cwd, packageManager }) => {
    const root = git(cwd, 'rev-parse', '--show-toplevel');
    if (!root) return 'Factory needs the project in a git repository.';
    if (existsSync(path.join(root, '.pnp.cjs')))
      return "Factory needs `node_modules`, Yarn Plug'n'Play has none.";
    return (
      packageManager in managers ||
      `Factory works with npm, pnpm, Yarn, Bun and Deno, not with \`${packageManager}\`.`
    );
  },
  async apply(ctx, { workflow: withWorkflow, model }) {
    const { cwd, framework, source, baseDir, packageManager, packageJson, i18n } = ctx.project;
    if (withWorkflow && !model) throw new Error('the workflow needs a `model`');
    const root = git(cwd, 'rev-parse', '--show-toplevel');
    // Git resolves links, `cwd` can have some
    const dir = git(cwd, 'rev-parse', '--show-prefix').replace(/\/$/, '');
    // GitHub holds back the CI of pull requests that a workflow opens
    const check = ['types:check', 'typecheck', 'type-check'].find(
      (name) => packageJson.scripts?.[name],
    );
    await ctx.write(
      'factory.config.ts',
      config(
        ctx.project,
        [source.dir, path.posix.join(baseDir, 'components'), 'public'].map((folder) =>
          path.posix.join(dir, folder),
        ),
        model,
        check && line(resolveCommand(packageManager, 'run', [check])!),
      ),
    );
    await ctx.write('factory.vite.ts', viteConfig(ctx.project));
    ctx.addDependencies({ '@fumadocs/factory': null }, true);
    // Astro has its own
    if (framework !== 'astro') ctx.addDependencies({ vite: null }, true);
    if (i18n)
      ctx.note(
        `If your translations are generated, add them to \`ignore\` in \`factory.config.ts\`, like \`${path.posix.join(dir, source.dir)}/**/*.ja.mdx\`.`,
      );
    ctx.note(
      `Let the agent check and finish the setup: \`AI_GATEWAY_API_KEY=your-key npx --no @fumadocs/factory run --init${model ? '' : ' --model provider/model'}\`.`,
    );
    const branch = defaultBranch(cwd);
    if (!withWorkflow) {
      ctx.note(
        `Try it on your branch: \`AI_GATEWAY_API_KEY=your-key npx --no @fumadocs/factory run --since ${branch} --model ${model ?? 'provider/model'}\`. See ${guide}.`,
      );
      return;
    }
    await ctx.write(
      path.join(git(cwd, 'rev-parse', '--show-cdup'), '.github/workflows/docs-factory.yml'),
      workflow(install(packageManager, [root, cwd]), dir, branch),
    );
    ctx.note(
      'Add an AI Gateway key to the secrets of the repository: `gh secret set AI_GATEWAY_API_KEY`.',
    );
    ctx.note(
      'Allow GitHub Actions to open pull requests: `gh api -X PUT repos/{owner}/{repo}/actions/permissions/workflow -F can_approve_pull_request_reviews=true`.',
    );
    ctx.note(`Commit the new files to your default branch. See ${guide}.`);
  },
} satisfies Feature<Options>;
