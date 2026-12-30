import path from 'node:path';
import { z } from 'zod';

const sha = z.string().regex(/^[0-9a-f]{40,64}$/);

/** commits to bring the docs up to date with */
const rangeSchema = z.object({
  from: z.string(),
  /** the working tree if unspecified */
  to: z.string().optional(),
});

export type Range = z.infer<typeof rangeSchema>;

/** another repository with code that the docs are about */
const codeSchema = z.object({
  /** `owner/name`, or the name of its folder */
  repository: z.string(),
  /** the absolute path of its clone, for the agent to read */
  dir: z.string().optional(),
  range: rangeSchema.optional(),
});

/** a job of the config to do, with when it last ran */
const jobRunSchema = z.object({ name: z.string(), since: z.iso.datetime().optional() });

export type JobRun = z.infer<typeof jobRunSchema>;

/** what to do, {@link prepare} and `publish()` run where no agent does */
export const taskSchema = z.object({
  /** names the branch of the pull request, like `issue-12` */
  id: z.string().regex(/^[\w-]{1,80}$/, 'expected up to 80 letters, digits, `-` and `_`'),
  title: z.string(),
  /** what to do, for a task that isn't only about commits */
  request: z.string().optional(),
  /** jobs of the config to do */
  jobs: z.array(jobRunSchema).min(1).optional(),
  /** the cron expression of a trigger, its due jobs are the task */
  cron: z.string().optional(),
  /** whether a push started it, and nobody asked. The config can turn that off with `sync`. */
  push: z.boolean().optional(),
  /** commits of this repository */
  range: rangeSchema.optional(),
  /** A fork PR can receive suggestions, never a commit to the base repository. */
  fork: z.number().int().positive().optional(),
  code: z.array(codeSchema).optional(),
  /** `upgrade` updates the Fumadocs packages and migrates the site, `init` makes the site load, and reviews the config, `create` writes the pages of a new site, and `request` is what its owner says about it */
  kind: z.enum(['upgrade', 'init', 'create']).optional(),
  /** the open pull request to continue on */
  pull: z
    .object({
      number: z.number(),
      branch: z.string(),
      head: sha,
      /** whether the factory opened it, then the run merges the base first */
      own: z.boolean(),
      /** files that conflict when merging `base` into `head`, resolved by the agent */
      conflicts: z.array(z.string()).optional(),
    })
    .optional(),
  /** URL of the issue, pull request or ticket that asked for it, its platform answers there */
  thread: z.url().optional(),
  /**
   * The branch of a new pull request, starts with {@link branchPrefix} and the `id`.
   *
   * It's decided once, so a second try to publish a result finds what the first one did.
   */
  branch: z.string().optional(),
  /**
   * The commit to start from.
   *
   * @defaultValue `HEAD`
   */
  base: sha.optional(),
  /**
   * What may change: paths of files and folders, and globs, relative to the root of the repository. The last match decides, `!` leaves files out.
   *
   * @defaultValue `include` of the config without `ignore`, and the whole site for an upgrade
   */
  files: z.array(z.string()).optional(),
  /** the branch to open a pull request against, the default branch if unspecified */
  target: z.string().optional(),
});

export type Task = z.infer<typeof taskSchema>;

/** the job `sync`, without the commits that it is about */
export const syncTask = { id: 'changes', title: 'Update the docs for recent changes' };

/** The task for jobs of the config. They share a pull request, so a service starts each on its own. */
export function jobsTask(jobs: JobRun[]): Task {
  const names: string[] = [];
  for (const { name } of jobs) names.push(name);
  const several = names.length > 1 ? `Docs jobs: ${names.join(', ')}` : undefined;
  // It changes more files than other jobs. Its branch says so, for the comments on its pull request.
  if (names.includes('upgrade'))
    return { id: 'upgrade', title: several ?? 'Upgrade Fumadocs', kind: 'upgrade', jobs };
  return several
    ? { id: 'jobs', title: several, jobs }
    : { id: `job-${names[0]}`, title: `Docs job: ${names[0]}`, jobs };
}

/** a task with everything that the machine of the agent can't decide */
export const preparedTaskSchema = taskSchema
  .required({ base: true, files: true, branch: true })
  .extend({
    range: rangeSchema.required().optional(),
    /** the commits of all ranges in Markdown, if they change code */
    change: z.string().optional(),
    /** the folder of the docs site relative to the root of the repository, `''` at the root */
    site: z.string().optional(),
    /** what the hooks of plugins can write next to `files`, like translations that the agent leaves alone */
    generated: z.array(z.string()).optional(),
    /** The jobs of the config, with the milliseconds between their runs, for a service that starts them. `null` is for one that only starts by hand, like `sync` when it's off. */
    schedule: z.record(z.string(), z.number().nullable()).optional(),
    /** open the pull request as a draft */
    draft: z.boolean(),
    limits: z.strictObject({
      /** answers of the model, against loops */
      steps: z.number().int().min(1).default(2000),
      /** with checks */
      minutes: z.number().positive().default(60),
      /** USD for the model, the call that reaches it is the last one. Only the AI Gateway reports the price of a call. */
      spend: z.number().positive().default(5),
    }),
  });

export type PreparedTask = z.infer<typeof preparedTaskSchema>;

/** whether a run has to resolve the conflicts of its pull request */
export const hasConflicts = ({ pull }: Pick<Task, 'pull'>): boolean =>
  Boolean(pull?.conflicts?.length);

/** of the branches that runs open pull requests from, like `docs-factory/issue-12.mb3k` */
export const branchPrefix = 'docs-factory/';

// git refuses some characters, and with dots the branches of a site in `changes.v2` would start like those of `changes` at the root
const scopeOf = (site: string) => site && `${site.replace(/[^\w/-]/g, '-')}/`;

/**
 * Where the branches of a task start, like `docs-factory/apps/docs/issue-12.` for the docs site in `apps/docs`.
 *
 * @param site - the folder of the docs site, or `''` when the repository has only one, so that runs continue the pull requests opened before Factory supported several. Upgrades use `''` too, because the docs sites share their pull request.
 */
export const prefixOf = (id: string, site: string): string =>
  `${branchPrefix}${scopeOf(site)}${id}.`;

/** whether a branch of {@link prefixOf} is of the docs site in `site` */
export function isBranchOf(branch: string, site: string): boolean {
  const start = branchPrefix + scopeOf(site);
  return branch.startsWith(start) && !branch.includes('/', start.length);
}

/** whether a file of the repository is the config of a docs site, and not of an example or a test */
export const isSiteConfig = (file: string): boolean =>
  /(^|\/)factory\.config\.m?[jt]s$/.test(file) &&
  !/(^|\/)(examples?|templates?|fixtures?|tests?)\//.test(file);

/** the folders of `sites` that aren't `site` or around it, their files are no code of `site` */
export function otherSites(site: string, sites: string[]): string[] {
  const others: string[] = [];
  for (const dir of sites) if (!`${site}/`.startsWith(dir && `${dir}/`)) others.push(dir);
  return others;
}

/** whether a file is one of `files` or in one of its folders, like in `.gitignore`. Empty entries, like of an unset variable, match nothing. */
export function matches(file: string, files: string[]): boolean {
  if (!file || /^\/|\/$|\/\/|[\0\r\n]|(?:^|\/)\.{1,2}(?:\/|$)/.test(file)) return false;
  let matched = false;
  for (const entry of files) {
    // `!(a|b)` is a glob
    const negated = /^!(?!\()/.test(entry);
    const target = negated ? entry.slice(1) : entry;
    if (!target) continue;
    const pattern = path.posix.normalize(target);
    const folder = pattern.replace(/\/?$/, '/');
    if (
      folder === './' ||
      file === pattern ||
      file.startsWith(folder) ||
      // paths have brackets, like `app/[lang]`
      path.posix.matchesGlob(file, pattern.replace(/\/$/, '/**').replace(/[[\]]/g, '[$&]'))
    )
      matched = !negated;
  }
  return matched;
}

// Hosts can run CI before anyone reviews an edit, a `.gitignore` can't.
export const canEdit = (file: string, files: string[]) =>
  !/(?:^|\/)\.git(?!ignore$)[^/]*(?:\/|$)/i.test(file) && matches(file, files);

/** whether the agent or a hook of a plugin can change a file */
export const canChange = (
  file: string,
  { files, generated = [] }: Pick<PreparedTask, 'files' | 'generated'>,
) => canEdit(file, files) || canEdit(file, generated);

/** the outcome of a run, from a machine that nothing trusts */
export const resultSchema = z.object({
  title: z.string(),
  summary: z.string(),
  files: z.array(
    z.object({
      path: z.string(),
      /** in base64, `null` for a removed file */
      content: z.string().nullable(),
      executable: z.boolean().optional(),
    }),
  ),
  /** paths that the agent edited too, but the task can't change */
  leftOut: z.array(z.string()).optional(),
  /** the checks that ran, with the output of those that fail */
  checks: z.array(z.object({ name: z.string(), output: z.string().optional() })),
  /** whether the agent was stopped before it finished */
  incomplete: z.boolean(),
  tokens: z.object({ input: z.number(), cached: z.number(), output: z.number() }),
});

export type Result = z.infer<typeof resultSchema>;
