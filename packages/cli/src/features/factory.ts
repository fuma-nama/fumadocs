import { spawnSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import path from 'node:path';
import type { Agent } from 'package-manager-detector';
import { resolveCommand } from 'package-manager-detector/commands';
import type { Feature } from '@/features';
import type { PackageManager } from '@/project';

// a type, not an interface: only types are assignable to the `Record` of `AnyFeature`
type Options = {
  /** whether GitHub Actions runs it */
  workflow: boolean;
  /** an AI Gateway model id, the workflow needs one */
  model?: string;
};

const guide = 'https://fumadocs.dev/docs/factory';

const workflowFile = '.github/workflows/docs-factory.yml';

const quote = (value: string) => `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

const yamlQuote = (value: string) => `'${value.replace(/'/g, "''")}'`;

const config = (
  source: string,
  file: string,
  model?: string,
  check?: string,
  include: string[] = [],
) => `import { defineConfig } from '@fumadocs/factory';
import { ${source} } from ${quote(file)};

export default defineConfig({
  ${source === 'source' ? source : `source: ${source}`},
${model ? `  model: ${quote(model)},\n` : ''}${check ? `  checks: [${quote(check)}],\n` : ''}${include.length > 0 ? `  // what the agent can edit next to the pages\n  include: [${include.map(quote).join(', ')}],\n` : ''}});
`;

/** how a runner gets each package manager. What npm installs is next to Node.js, where the sandbox sees it too. */
const managers: Partial<Record<PackageManager, string>> = {
  npm: '',
  pnpm: 'corepack enable && ',
  yarn: 'corepack enable && ',
  bun: 'npm install -g bun && ',
  deno: 'npm install -g deno && ',
};

/** @param scripts - whether packages can run their scripts, Deno runs none by default */
function install(pm: PackageManager, dirs: string[], scripts: boolean): string {
  const agent: Agent =
    pm === 'yarn' && dirs.some((dir) => existsSync(path.join(dir, '.yarnrc.yml')))
      ? 'yarn@berry'
      : pm;
  const flags: string[] = [];
  if (!scripts && pm !== 'deno')
    flags.push(agent === 'yarn@berry' ? '--mode=skip-build' : '--ignore-scripts');
  const { command, args } = resolveCommand(agent, 'frozen', flags)!;
  return `${managers[pm]}${command} ${args.join(' ')}`;
}

const steps = (install: string, condition = '') => `- ${condition}uses: actions/setup-node@v7
        with:
          node-version: 24
          package-manager-cache: false
      - ${condition}run: ${install}`;

const isAllowed = `if: \${{ !steps.access.outputs.denied }}
        `;

/** the site can have its own lockfile */
const defaults = (dir: string) =>
  dir ? `\ndefaults:\n  run:\n    working-directory: ${yamlQuote(dir)}\n` : '';

/** the upgrade doesn't support Deno */
const weekly = `
  schedule:
    # updates of Fumadocs, each Monday
    - cron: '0 6 * * 1'`;

const upgradeInput = `
      upgrade:
        description: Update Fumadocs
        type: boolean`;

/** `npx` runs a command of the same name from any package of the site, and `publish` has a token that can write */
const command = 'node -e import("@fumadocs/factory/bin")';

const workflow = (
  pm: PackageManager,
  dir: string,
  branch: string,
  root: string,
) => `name: Fumadocs Factory

on:
  push:
    branches: [${yamlQuote(branch)}]
  issues:
    types: [labeled]
  issue_comment:
    types: [created]
  pull_request_review_comment:
    types: [created]${pm === 'deno' ? '' : weekly}
  workflow_dispatch:
    inputs:
      since:
        description: Update the docs for the changes since this commit
      issue:
        description: Work on this issue${pm === 'deno' ? '' : upgradeInput}
  repository_dispatch:
    types: [docs-factory]

# one run at a time for each issue and pull request, because its runs share a branch
concurrency:
  group: docs-factory-\${{ github.event.issue.number || github.event.pull_request.number || inputs.issue || github.event.client_payload.id || ((github.event_name == 'schedule' || inputs.upgrade) && 'upgrade') || 'changes' }}
  queue: max

permissions: {}

env:
  # more websites that the agent can reach, like your CMS, separated by commas
  WEBSITES: ''
  # to add GitLab, Linear or a chat, call \`cli()\` in a \`factory.ts\`, and change this to \`node factory.ts\`
  FACTORY: ${command}
${defaults(dir)}
jobs:
  run:
    if: >-
      (github.event_name != 'issues' || github.event.label.name == 'docs') &&
      (!github.event.comment || (
        contains(github.event.comment.body, '@fumadocs') &&
        (!github.event.pull_request || github.event.pull_request.head.repo.full_name == github.repository)
      )) &&
      (github.event.sender.type != 'Bot' || !(github.event.comment || github.event.label))
    runs-on: ubuntu-latest
    permissions:
      contents: read
      issues: read
      pull-requests: read
    outputs:
      task: \${{ steps.prepare.outputs.task }}
    steps:
      # a run costs money, so only people who can push may comment or label to start one
      - id: access
        if: github.event.comment || github.event.label
        run: gh api "repos/$GITHUB_REPOSITORY/collaborators/$GITHUB_ACTOR/permission" --jq 'select(.permission != "admin" and .permission != "write") | "denied=true"' >> "$GITHUB_OUTPUT"
        working-directory: /
        env:
          GH_TOKEN: \${{ github.token }}
      # \`actions/checkout\` would run Git after the agent, in a folder that the agent could change
      - ${isAllowed}run: gh auth setup-git && git clone --quiet "https://github.com/$GITHUB_REPOSITORY.git" "$GITHUB_WORKSPACE"
        working-directory: /
        env:
          GH_TOKEN: \${{ github.token }}
      ${steps(install(pm, [root, path.join(root, dir)], true), isAllowed)}
      # if your site imports other packages of this repository, add their build here, with the same \`if\`

      # decides what the agent may change, before it starts
      - id: prepare
        ${isAllowed}run: |
          mkdir "$RUNNER_TEMP/factory"
          $FACTORY prepare \${ISSUE:+--issue "$ISSUE"} --out "$RUNNER_TEMP/factory/task.json"
          test ! -f "$RUNNER_TEMP/factory/task.json" || echo task=true >> "$GITHUB_OUTPUT"
        # \`limits\` only end the agent
        timeout-minutes: 10
        env:
          GITHUB_TOKEN: \${{ github.token }}
          ISSUE: \${{ inputs.issue }}
          # variables of your content source go here, in the env of the awf step, and in its command as --env NAME="$NAME". The agent can read them.
      - if: steps.prepare.outputs.task
        uses: actions/upload-artifact@v7
        with:
          name: task
          path: \${{ runner.temp }}/factory/task.json
      - if: steps.prepare.outputs.task
        id: sandbox
        uses: github/gh-aw-firewall@bd442cf6ced4047bc5971d49e2813dbbe30b494d # v0.29.31
        with:
          version: v0.29.31
          pull-images: true
      # The agent works in a container with a home of its own. The proxy next to it adds the key to the
      # requests for the model, so the container never has the key.
      - if: steps.prepare.outputs.task
        run: |
          : "\${OPENAI_API_KEY:?add the secret AI_GATEWAY_API_KEY to the repository}"
          mkdir "$RUNNER_TEMP/home"
          awf \\
            --config "$(node -p "require.resolve('@fumadocs/factory/awf.json')")" \\
            --allow-domains-file <(echo "$WEBSITES") \\
            --image-tag "$IMAGE_TAG" \\
            --env AI_GATEWAY_BASE_URL=http://172.30.0.30:10000/v4/ai \\
            --env AI_GATEWAY_API_KEY=placeholder \\
            --env NODE_USE_ENV_PROXY=1 \\
            --env CI=true \\
            --mount "$RUNNER_TEMP/factory:$RUNNER_TEMP/factory:rw" \\
            --home "$RUNNER_TEMP/home" \\
            --container-workdir "$PWD" \\
            -- npx --no @fumadocs/factory run "$RUNNER_TEMP/factory/task.json" --out "$RUNNER_TEMP/factory/result.json"
          # a file, and not a link to another one of the runner
          test -f "$RUNNER_TEMP/factory/result.json" && test ! -L "$RUNNER_TEMP/factory/result.json"
        env:
          IMAGE_TAG: \${{ steps.sandbox.outputs.image-tag }}
          OPENAI_API_KEY: \${{ secrets.AI_GATEWAY_API_KEY }}
      - if: steps.prepare.outputs.task
        uses: actions/upload-artifact@v7
        with:
          name: result
          path: \${{ runner.temp }}/factory/result.json

  # opens the pull request, with nothing of the agent but its result
  publish:
    needs: run
    if: needs.run.outputs.task
    runs-on: ubuntu-latest
    timeout-minutes: 10
    permissions:
      contents: write
      issues: write
      pull-requests: write
    steps:
      - uses: actions/checkout@v7
        with:
          ref: \${{ github.event.repository.default_branch }}
          persist-credentials: false
      ${steps(install(pm, [root, path.join(root, dir)], false))}
      - uses: actions/download-artifact@v8
        with:
          path: \${{ runner.temp }}/factory
          merge-multiple: true
      - run: $FACTORY publish "$RUNNER_TEMP/factory/task.json" "$RUNNER_TEMP/factory/result.json" >> "$GITHUB_STEP_SUMMARY"
        env:
          GITHUB_TOKEN: \${{ github.token }}
`;

function defaultBranch(cwd: string): string {
  const git = (...args: string[]) =>
    spawnSync('git', args, { cwd, encoding: 'utf8', timeout: 30_000 }).stdout ?? '';
  // a new clone doesn't know it before its first fetch
  const remote = /^ref: refs\/heads\/(\S+)/.exec(git('ls-remote', '--symref', 'origin', 'HEAD'));
  return remote?.[1] ?? (git('symbolic-ref', '--quiet', '--short', 'HEAD').trim() || 'main');
}

function gitRoot(cwd: string): string | undefined {
  const result = spawnSync('git', ['rev-parse', '--show-toplevel'], { cwd, encoding: 'utf8' });
  if (result.status !== 0) return undefined;
  const trimmed = result.stdout.trim();
  return existsSync(trimmed) ? realpathSync(trimmed) : trimmed;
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
  supports: ({ cwd, source, baseDir, packageManager }) => {
    const root = gitRoot(cwd);
    if (root === undefined) return 'Factory needs the project in a git repository.';
    if (existsSync(path.join(root, '.pnp.cjs')))
      return "Factory needs `node_modules`, Yarn Plug'n'Play has none.";
    if (!(packageManager in managers))
      return `Factory works with npm, pnpm, Yarn, Bun and Deno, not with \`${packageManager}\`.`;
    return (
      source.loader ||
      source.dynamic ||
      existsSync(path.join(cwd, 'factory.config.ts')) ||
      `\`${path.posix.join(baseDir, 'lib/source.ts')}\` exports no \`source\` or \`getSource()\`. Write \`factory.config.ts\` by hand, with your \`loader()\` as the \`source\`, then run this again. See ${guide}/config#source.`
    );
  },
  async apply(ctx, { workflow: withWorkflow, model }) {
    const { cwd, source, baseDir, packageManager, packageJson } = ctx.project;
    const real = realpathSync(cwd);
    const root = gitRoot(cwd)!;
    if (withWorkflow && !model) throw new Error('the workflow needs a `model`');
    // otherwise it was written by hand
    if (source.loader || source.dynamic) {
      // GitHub holds back the CI of pull requests that a workflow opens
      const check = ['types:check', 'typecheck', 'type-check'].find(
        (name) => packageJson.scripts?.[name],
      );
      await ctx.write(
        'factory.config.ts',
        config(
          source.loader ? 'source' : 'getSource',
          `./${path.posix.join(baseDir, 'lib/source')}`,
          model,
          check && `${packageManager} run ${check}`,
          // the factory can't tell the folders of the site from your code there
          real === realpathSync(root)
            ? [path.posix.join(baseDir, 'components/**'), 'public/**']
            : undefined,
        ),
      );
    } else ctx.note('Your `factory.config.ts` was kept, so runs use the `model` in it.');
    ctx.addDependencies({ '@fumadocs/factory': null }, true);
    if (!withWorkflow) {
      ctx.note(
        `Try it on your branch: \`AI_GATEWAY_API_KEY=your-key npx --no @fumadocs/factory run --since main --model ${model ?? 'provider/model'}\`. See ${guide}/cli.`,
      );
      return;
    }
    const dir = path.relative(root, real).split(path.sep).join('/');
    await ctx.write(
      path.join(path.relative(real, root), workflowFile),
      workflow(packageManager, dir, defaultBranch(root), root),
    );
    ctx.note(
      'Create an AI Gateway key with a budget, and add it to the secrets of the repository: `gh secret set AI_GATEWAY_API_KEY`.',
    );
    ctx.note(
      'Allow GitHub Actions to open pull requests: `gh api -X PUT repos/{owner}/{repo}/actions/permissions/workflow -F can_approve_pull_request_reviews=true`.',
    );
    ctx.note('Create the label for issues that need docs: `gh label create docs`.');
    ctx.note(
      'Optional: let the agent write down how your project writes its docs, in `AGENTS.md`: `AI_GATEWAY_API_KEY=your-key npx --no @fumadocs/factory run --init`.',
    );
    ctx.note(
      `Commit the new files to your default branch. From then on, pushes, issues with the \`docs\` label and comments with \`@fumadocs\` start a run.${packageManager === 'deno' ? '' : ' Each Monday, a run upgrades Fumadocs.'} See ${guide}.`,
    );
  },
} satisfies Feature<Options>;
