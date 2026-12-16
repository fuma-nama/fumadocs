import path from 'node:path';
import { describeChange } from './change';
import { loadConfig, type LoadedConfig } from './config';
import { type Docs, openDocs } from './docs';
import { commit, type Git, merges, openGit } from './git';
import { manifests } from './packages';
import { branchPrefix, type PreparedTask, preparedTaskSchema, type Task } from './task';

/**
 * Fetches the commits of a task, and decides what its run may do.
 *
 * It reads the config of the current checkout, so call it where no agent has edited files yet.
 *
 * @returns `undefined` when the commits change no code, and nothing else is asked for
 */
export async function prepare(task: Task): Promise<PreparedTask | undefined> {
  const git = await openGit();
  const { id, kind, range, request } = task;
  const base = task.base ?? (await commit(git, 'HEAD'));
  let { pull } = task;
  if (pull) {
    await commit(git, pull.head);
    // the run and `publish` both merge the base, with a conflict the task gets a new pull request
    if (pull.own && !(await merges(git, pull.head, base))) pull = undefined;
  }
  const config = await loadConfig();
  // a setup and an upgrade don't look at the pages
  const docs = kind ? undefined : await openDocs(git.root, config);
  // a request can be about the edits of the docs
  const ignore = docs && !request ? [...config.ignore, ...docs.files] : config.ignore;
  const change = range && (await describeChange(git, range, ignore));
  if (range && !change && !request) return;
  return preparedTaskSchema.parse({
    ...task,
    // refs like `HEAD~1` mean another commit after the run checks out a pull request
    range: range && {
      from: await commit(git, range.from),
      to: range.to && (await commit(git, range.to)),
    },
    change,
    pull,
    branch: task.branch ?? `${branchPrefix}${id}.${Date.now().toString(36)}`,
    base,
    files: task.files ?? filesOf(siteOf(git), task, config, docs),
    // none in a detached checkout
    target: task.target ?? ((await git('branch', '--show-current')).trim() || undefined),
    draft: config.draft ?? true,
    limits: config.limits ?? {},
  });
}

/** the folder of the site, relative to the root of the repository */
export const siteOf = ({ root }: Git) =>
  path.relative(root, process.cwd()).split(path.sep).join('/');

/** what later runs and installations follow, only an entry of `include` allows it */
const guarded = [
  '**/AGENTS.md',
  '**/CLAUDE.md',
  '**/factory.config.*',
  // a folder of `source` has hidden folders too, like `.claude`
  '**/.*/**',
  ...manifests,
];

const not = (file: string) => `!${file}`;

function filesOf(site: string, { kind }: Task, config: LoadedConfig, docs?: Docs): string[] {
  // a setup without a checkout by hand commits the files of `fumadocs feature factory` too
  if (kind === 'init')
    return [
      path.posix.join(site, 'AGENTS.md'),
      // one is often a link to the other
      path.posix.join(site, 'CLAUDE.md'),
      path.posix.join(site, 'factory.config.ts'),
      ...manifests,
    ];

  const ignored = config.ignore.map(not);
  // hosts run the CI of a branch before anyone reviews it, `publish()` refuses these too
  const hosts = ['!**/.git*', '!**/.git*/**'];
  // globs leave out hidden files
  if (!docs) return [path.posix.join(site, '**'), ...ignored, ...manifests, ...hosts];
  const { files, translations } = docs;
  if (files.length + config.include.length === 0)
    throw new Error(
      'the pages of `source` have no files in the repository, name them in `include` of `factory.config.ts`',
    );
  // not the files next to its folders, they configure builds and deployments. At the root, the folders can be the code of the project.
  if (site) files.unshift(`${site}/*/**`);
  return [
    ...files,
    ...translations.map(not),
    ...guarded.map(not),
    ...config.include,
    ...ignored,
    ...hosts,
  ];
}
