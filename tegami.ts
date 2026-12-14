import { type Draft, tegami, type TegamiContext } from 'tegami';
import { createCli } from 'tegami/cli';
import { github } from 'tegami/plugins/github';
import { x } from 'tinyexec';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const paper = tegami({
  npm: {
    trustedPublish: {
      provider: 'github',
      workflow: 'release.yml',
    },
  },
  plugins: [
    github({
      repo: 'fuma-nama/fumadocs',
      versionPr: {
        base: 'dev',
      },
    }),
    {
      name: 'custom',
      applyCliDraft() {
        updateStackblitzVersions();
      },
      async willPublish({ pkg }) {
        console.log(`building ${pkg.name}`);
        await x('pnpm', ['turbo', 'run', 'build', `--filter=${pkg.name}`], {
          throwOnError: true,
        });
      },
    },
    {
      name: 'codemods',
      // before the npm plugin writes the new versions, which `checkCodemods` bumps from the current ones
      enforce: 'pre',
      initCli(cli) {
        cli
          .command('check-codemods', { description: 'fail when a major release has no codemod' })
          .action(async ({ context }) => checkCodemods(context, await paper.draft()));
      },
      applyDraft(draft) {
        checkCodemods(this, draft);
      },
    },
  ],
  ignore: [/^example-/, 'docs', 'root', 'shared', 'tsconfig'],

  groups: {
    fumadocs: {
      syncBump: true,
      syncGitTag: true,
    },
    cli: {
      syncBump: true,
      syncGitTag: true,
    },
  },
  packages: {
    'fumadocs-ui': { group: 'fumadocs' },
    '@fumadocs/base-ui': { group: 'fumadocs' },
    '@fumadocs/radix-ui': { group: 'fumadocs' },
    'fumadocs-core': { group: 'fumadocs' },
    'create-fumadocs-app': { group: 'cli' },
    'create-fumadocs-versions': { group: 'cli' },
  },
});

void createCli(paper).parseAsync();

/**
 * A package that a changelog bumps to a new major ships the codemod of that major, `fumadocs codemod <package>`.
 * Packages bumped only by their group's sync bump have no breaking change to migrate.
 */
function checkCodemods({ cwd, graph }: TegamiContext, draft: Draft) {
  const missing = new Set<string>();
  for (const entry of draft.getChangelogs()) {
    for (const [name, { type }] of entry.packages) {
      if (type !== 'major') continue;
      for (const pkg of graph.getByName(name)) {
        const version = draft.getPackageDraft(pkg.id)?.bumpVersion(pkg);
        if (!version) continue;
        const file = `packages/cli/src/migrations/${pkg.name.replace(/^@/, '').replace('/', '-')}-${version.split('.')[0]}.ts`;
        if (!existsSync(join(cwd, file))) missing.add(`${pkg.name} ${version}: ${file}`);
      }
    }
  }
  if (missing.size > 0)
    throw new Error(
      `Major releases need a codemod, registered in \`migrations\` of packages/cli/src/migrations/index.ts:\n${Array.from(missing).join('\n')}`,
    );
}

/**
 * Update template for StackBlitz
 */
function updateStackblitzVersions() {
  console.log('updating StackBlitz versions');
  const root = dirname(fileURLToPath(import.meta.url));

  const packageDirs = {
    'fumadocs-core': 'packages/core',
    'fumadocs-mdx': 'packages/mdx',
    'fumadocs-ui': 'packages/ui',
  };

  const stackblitzPath = join(root, 'examples/stackblitz/package.json');
  const stackblitz = JSON.parse(readFileSync(stackblitzPath, 'utf8'));

  for (const [name, dir] of Object.entries(packageDirs)) {
    if (!stackblitz.dependencies || !(name in stackblitz.dependencies)) continue;

    const { version } = JSON.parse(readFileSync(join(root, dir, 'package.json'), 'utf8'));
    stackblitz.dependencies[name] = version;
  }

  writeFileSync(stackblitzPath, `${JSON.stringify(stackblitz, null, 2)}\n`);
}
