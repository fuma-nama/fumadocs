import fs from 'node:fs/promises';
import { Octokit } from '@octokit/core';
import { paginateRest } from '@octokit/plugin-paginate-rest';
import { retry } from '@octokit/plugin-retry';
import { throttling } from '@octokit/plugin-throttling';
import { RequestError } from '@octokit/request-error';
import { z } from 'zod';
import { openGit, repositoryOf } from './git';
import { defuse, defuseText, mentions } from './markdown';
export { mentions } from './markdown';
import { formatResult, type Platform, type Published } from './platform';
import {
  branchPrefix,
  isBranchOf,
  type PreparedTask,
  type Range,
  type Result,
  type Task,
} from './task';

export interface GitHubOptions {
  token: string;
  /** `owner/name` */
  repository: string;
  /**
   * URL of the REST API, like `https://github.example.com/api/v3`. Octokit finds the one of GraphQL next to it.
   *
   * @defaultValue 'https://api.github.com'
   */
  url?: string;
}

/**
 * Issues, pull requests and events of GitHub.
 *
 * @param options - the ones of the job in GitHub Actions by default, or of the remote `origin`
 */
export function github(options?: GitHubOptions): Required<Omit<Platform, 'notify'>> {
  const { env } = process;

  async function readOptions(): Promise<GitHubOptions> {
    if (options) return options;
    const token = env.GH_TOKEN || env.GITHUB_TOKEN;
    if (!token) throw new Error('set `GITHUB_TOKEN` or `GH_TOKEN` to use GitHub');
    const repository = env.GITHUB_REPOSITORY || (await repositoryOf(await openGit()));
    if (!repository)
      throw new Error('the remote `origin` is not on github.com, set `GITHUB_REPOSITORY`');
    return { token, repository, url: env.GITHUB_API_URL };
  }

  return {
    async task(issue) {
      if (issue) {
        // a number, `#12` or the URL
        const [, digits] = /^#?(\d+)$/.exec(issue) ?? [];
        if (!digits && !/^https:\/\/[^/]+\/[^/]+\/[^/]+\/(?:issues|pull)\/\d+$/.test(issue)) return;
        const connection = connect(await readOptions());
        const { octokit, repo } = connection;
        // another platform can know the issue of another repository, or of another GitHub
        const number = digits
          ? Number(digits)
          : threadOf(
              issue,
              (await octokit.request('GET /repos/{owner}/{repo}', repo)).data.html_url,
            )?.number;
        return number ? issueTask(connection, number) : undefined;
      }
      const { GITHUB_EVENT_NAME: name, GITHUB_EVENT_PATH: file } = env;
      if (!name || !file) return;
      const event = eventSchema.parse(JSON.parse(await fs.readFile(file, 'utf8')));
      const resolved = await readOptions();
      const found = await taskFromEvent(name, event, resolved);
      if (found) await acknowledge(event, resolved).catch(() => undefined);
      return found;
    },
    async pull(prefix) {
      const { octokit, repo, repository } = connect(await readOptions());
      // the newest first
      const pages = octokit.paginate.iterator('GET /repos/{owner}/{repo}/pulls', {
        ...repo,
        per_page: 100,
      });
      for await (const { data } of pages)
        for (const { number, head } of data)
          if (head.ref.startsWith(prefix) && isOwn(head, repository))
            return { number, branch: head.ref, head: head.sha, own: true };
    },
    publish: async (task, result) => publish(task, result, connect(await readOptions())),
  };
}

const Client = Octokit.plugin(paginateRest, retry, throttling);

type Connection = ReturnType<typeof connect>;

function connect({ token, repository, url }: GitHubOptions) {
  const [owner, repo] = repository.split('/');
  // only for limits that end soon
  const wait = (seconds: number, _: object, __: Octokit, retries: number) =>
    seconds <= 60 && retries < 2;
  const octokit = new Client({
    auth: token,
    baseUrl: url,
    request: {
      // Octokit waits forever
      fetch: (input: string, init: RequestInit) =>
        fetch(input, { ...init, signal: AbortSignal.timeout(60_000) }),
    },
    // the defaults, and 409: a merge conflict stays one
    retry: { doNotRetry: [400, 401, 403, 404, 409, 410, 422, 451] },
    throttle: { id: repository, onRateLimit: wait, onSecondaryRateLimit: wait },
  });
  octokit.hook.error('request', (error) => {
    // GitHub only says `Not Found`
    if (error instanceof RequestError)
      error.message = `${error.request.method} ${error.request.url}: ${error.message}`;
    throw error;
  });
  return { octokit, repository, repo: { owner, repo } };
}

/** the issue or pull request number (and optional diff thread root comment) of a GitHub URL at `home` */
function threadOf(
  thread: string,
  home: string,
): { number: number; reviewComment?: number } | undefined {
  // GitHub ignores the case of names
  if (!thread.toLowerCase().startsWith(`${home.toLowerCase()}/`)) return;
  const [, kind, number, comment] =
    /^(issues|pull)\/(\d+)(?:#discussion_r(\d+))?$/.exec(thread.slice(home.length + 1)) ?? [];
  if (!number || (kind === 'issues' && comment)) return;
  return { number: Number(number), reviewComment: comment ? Number(comment) : undefined };
}

/** whether a branch is in the repository itself. The types don't know that the repository of a deleted fork is `null`. */
const isOwn = ({ repo }: { repo: { full_name: string } | null }, repository: string) =>
  repo?.full_name === repository;

/** what we read of an event, the rest can be private. See https://docs.github.com/en/webhooks/webhook-events-and-payloads */
export const eventSchema = z.object({
  action: z.string().optional(),
  before: z.string().optional(),
  after: z.string().optional(),
  issue: z.object({ number: z.number(), state: z.string().optional() }).optional(),
  pull_request: z.object({ number: z.number(), state: z.string().optional() }).optional(),
  comment: z
    .object({
      id: z.number(),
      in_reply_to_id: z.number().optional(),
      body: z.string(),
      /** of review comments */
      path: z.string().optional(),
      line: z.number().nullish(),
      diff_hunk: z.string().optional(),
    })
    .optional(),
  review: z.object({ id: z.number(), body: z.string().nullish() }).optional(),
  sender: z.object({ login: z.string(), type: z.string().optional() }).optional(),
  inputs: z
    .object({
      since: z.string().optional(),
      upgrade: z.union([z.boolean(), z.string()]).optional(),
    })
    .nullish(),
  client_payload: z
    .object({
      id: z.unknown(),
      title: z.unknown(),
      body: z.unknown(),
      /** a push to another repository */
      repository: z.unknown(),
      before: z.unknown(),
      after: z.unknown(),
    })
    .partial()
    .nullish(),
});

export type GitHubEvent = z.infer<typeof eventSchema>;

/** whether someone who can push asks for the factory, with a comment, a review or a label */
export async function isRequest(
  { action, issue, pull_request: pull, comment, review, sender }: GitHubEvent,
  options: GitHubOptions,
): Promise<boolean> {
  // like an app that labels the issues of strangers
  if (!sender || sender.type === 'Bot' || issue?.state === 'closed' || pull?.state === 'closed')
    return false;
  const asks = comment
    ? action === 'created' && mentions(comment.body)
    : review
      ? action === 'submitted' && typeof review.body === 'string' && mentions(review.body)
      : // the one of an issue template is added by who opened the issue
        action === 'labeled' && issue;
  if (!asks) return false;
  const { octokit, repo } = connect(options);
  const { data } = await octokit.request(
    'GET /repos/{owner}/{repo}/collaborators/{username}/permission',
    { ...repo, username: sender.login },
  );
  return data.permission === 'admin' || data.permission === 'write';
}

/** adds an eyes reaction to the comment or labeled issue that started a run */
export async function acknowledge(
  { issue, comment, review }: GitHubEvent,
  options: GitHubOptions,
): Promise<void> {
  if (review && !comment) return;
  const { octokit, repo } = connect(options);
  if (comment?.path)
    await octokit.request('POST /repos/{owner}/{repo}/pulls/comments/{comment_id}/reactions', {
      ...repo,
      comment_id: comment.id,
      content: 'eyes',
    });
  else if (comment)
    await octokit.request('POST /repos/{owner}/{repo}/issues/comments/{comment_id}/reactions', {
      ...repo,
      comment_id: comment.id,
      content: 'eyes',
    });
  else if (issue)
    await octokit.request('POST /repos/{owner}/{repo}/issues/{issue_number}/reactions', {
      ...repo,
      issue_number: issue.number,
      content: 'eyes',
    });
}

async function issueTask(
  connection: Connection,
  number: number,
  comment?: GitHubEvent['comment'],
  openOnly = false,
): Promise<Task | undefined> {
  const { octokit, repo } = connection;
  const { data: issue } = await octokit.request('GET /repos/{owner}/{repo}/issues/{issue_number}', {
    ...repo,
    issue_number: number,
  });
  if (issue.pull_request) return pullTask(connection, number, comment, openOnly);
  if (openOnly && issue.state === 'closed') return;
  return {
    id: `issue-${number}`,
    title: issue.title,
    request: await describeThread(connection, issue, false, comment),
    thread: issue.html_url,
  };
}

async function pullTask(
  connection: Connection,
  number: number,
  comment: GitHubEvent['comment'],
  openOnly = false,
  isReview = false,
): Promise<Task | undefined> {
  const { octokit, repo, repository } = connection;
  const { data: pull } = await octokit.request('GET /repos/{owner}/{repo}/pulls/{pull_number}', {
    ...repo,
    pull_number: number,
  });
  if (openOnly && pull.state === 'closed') return;
  const { head, base } = pull;
  const openOwn = pull.state === 'open' && isOwn(head, repository);
  // `GET /pulls` can lag behind recent branch commits; read the branch tip directly when available
  const headSha = openOwn
    ? ((
        await commitOf(connection, `heads/${head.ref}`).catch((error: unknown) => {
          if (error instanceof RequestError && error.status === 404) return undefined;
          throw error;
        })
      )?.sha ?? head.sha)
    : head.sha;
  const reviewComment = comment?.path ? (comment.in_reply_to_id ?? comment.id) : undefined;
  const requestKind = isReview ? 'review' : comment?.path ? 'line' : 'comment';
  return {
    id: `pr-${number}`,
    title: pull.title,
    request: await describeThread(connection, pull, true, comment, requestKind),
    range: { from: base.sha, to: headSha },
    kind: openOwn && head.ref.startsWith(`${branchPrefix}upgrade.`) ? 'upgrade' : undefined,
    target: base.ref,
    // the branches of forks can't be pushed to
    pull: openOwn
      ? { number, branch: head.ref, head: headSha, own: head.ref.startsWith(branchPrefix) }
      : undefined,
    thread: reviewComment ? `${pull.html_url}#discussion_r${reviewComment}` : pull.html_url,
  };
}

/** @returns `undefined` for a new or a deleted branch */
function changesTask(range: Range, repository?: string): Task | undefined {
  if (/^0+$/.test(range.from) || /^0+$/.test(range.to ?? '')) return;
  const task = { id: 'changes', title: 'Update the docs for recent changes' };
  return repository ? { ...task, code: [{ repository, range }] } : { ...task, range };
}

const upgradeTask = (): Task => ({ id: 'upgrade', title: 'Upgrade Fumadocs', kind: 'upgrade' });

/** the task of a webhook or GitHub Actions event, `undefined` when it asks for nothing */
export async function taskFromEvent(
  name: string,
  event: GitHubEvent,
  options: GitHubOptions,
): Promise<Task | undefined> {
  const { comment, review, issue, pull_request: pull } = event;
  switch (name) {
    case 'push':
      if (!event.before || !event.after) return;
      return changesTask({ from: event.before, to: event.after });
    case 'issues':
    case 'issue_comment':
    case 'pull_request_review':
    case 'pull_request_review_comment': {
      if (!(await isRequest(event, options))) return;
      const connection = connect(options);
      const request = comment ?? (review?.body ? { id: review.id, body: review.body } : undefined);
      if (request && pull) return pullTask(connection, pull.number, request, true, Boolean(review));
      if (!issue) return;
      return issueTask(connection, issue.number, request, true);
    }
    case 'workflow_dispatch':
      if (String(event.inputs?.upgrade) === 'true') return upgradeTask();
      return changesTask({ from: event.inputs?.since || 'HEAD~1' });
    case 'schedule':
      return upgradeTask();
    case 'repository_dispatch': {
      const { id, title, body, repository, before, after } = event.client_payload ?? {};
      if (typeof repository === 'string') {
        if (typeof before !== 'string' || typeof after !== 'string')
          throw new Error(
            '`client_payload` with a `repository` needs `before` and `after`, the commits of its push',
          );
        return changesTask({ from: before, to: after }, repository);
      }
      // of another platform
      if (id === undefined && title === undefined) return;
      if (typeof id !== 'string' || !/^[\w-]{1,60}$/.test(id) || typeof title !== 'string')
        throw new Error(
          '`client_payload` needs an `id` of up to 60 letters, digits, `-` and `_`, and a `title`',
        );
      return { id: `request-${id}`, title, request: typeof body === 'string' ? body : undefined };
    }
  }
}

/** characters of the comments that the agent gets, the newest ones */
const maxComments = 60_000;

async function describeThread(
  { octokit, repo }: Connection,
  { number, title, body }: { number: number; title: string; body?: string | null },
  isPull: boolean,
  request?: GitHubEvent['comment'],
  requestKind: 'comment' | 'line' | 'review' = 'comment',
): Promise<string> {
  const list = { ...repo, per_page: 100 };
  const pull = { ...list, pull_number: number };
  const [thread, lines, reviews] = await Promise.all([
    octokit.paginate('GET /repos/{owner}/{repo}/issues/{issue_number}/comments', {
      ...list,
      issue_number: number,
    }),
    isPull
      ? octokit.paginate('GET /repos/{owner}/{repo}/pulls/{pull_number}/comments', pull)
      : Promise.resolve([]),
    isPull
      ? octokit.paginate('GET /repos/{owner}/{repo}/pulls/{pull_number}/reviews', pull)
      : Promise.resolve([]),
  ]);
  const comments = [...thread, ...lines, ...reviews];
  const date = (comment: (typeof comments)[number]) =>
    ('created_at' in comment ? comment.created_at : comment.submitted_at) ?? '';
  comments.sort((a, b) => date(b).localeCompare(date(a)));
  let shown = '';
  let older = 0;
  for (const comment of comments) {
    const sameTable =
      requestKind === 'review'
        ? 'submitted_at' in comment
        : requestKind === 'line'
          ? 'path' in comment
          : !('path' in comment) && !('submitted_at' in comment);
    // most reviews are only comments on lines
    if ((sameTable && comment.id === request?.id) || !comment.body) continue;
    if (shown.length >= maxComments) {
      older++;
      continue;
    }
    let author = comment.user?.login ?? 'a deleted user';
    if ('path' in comment)
      author += ` on ${place(comment.path, comment.line ?? comment.original_line)}`;
    shown = `\n\n### Comment of ${author}\n\n${comment.body}${shown}`;
  }

  let out = `## #${number}: ${title}\n\n${body ?? ''}`;
  if (older > 0) out += `\n\n(${older} older comments left out)`;
  out += shown;
  if (!request) return out;

  out += `\n\n## The request of a maintainer\n\n${request.body}`;
  if (request.path)
    out += `\n\nIt is on ${place(request.path, request.line)}:\n\n${request.diff_hunk ?? ''}`;
  return out;
}

const place = (path: string, line?: number | null) => `${path}${line ? ` line ${line}` : ''}`;

/**
 * Commits the edits of a run to its pull request, or opens one. No commit is ever overwritten, and a branch that someone else pushed to stays as it is.
 *
 * GitHub can do what a request asks for and lose the answer. So Octokit and callers may try again, each step finds what an earlier try did. Only a comment can appear twice.
 */
async function publish(
  task: PreparedTask,
  result: Result,
  connection: Connection,
): Promise<Published | undefined> {
  const { octokit, repo } = connection;
  const { files } = result;
  const { data } = await octokit.request('GET /repos/{owner}/{repo}', repo);
  const { html_url, default_branch } = data;
  // another platform answers in its own threads
  const target = task.thread ? threadOf(task.thread, html_url) : undefined;
  const issue = target?.number;
  const reply = async (body: string) => {
    if (!target) return;
    const text = defuse(body);
    if (target.reviewComment) {
      const answered = await octokit
        .request('POST /repos/{owner}/{repo}/pulls/{pull_number}/comments/{comment_id}/replies', {
          ...repo,
          pull_number: target.number,
          comment_id: target.reviewComment,
          body: text,
        })
        .catch((error: unknown) => {
          // the review comment was deleted during the run
          if (error instanceof RequestError && error.status === 404) return undefined;
          throw error;
        });
      if (answered) return { url: answered.data.html_url };
    }
    const { data } = await octokit.request(
      'POST /repos/{owner}/{repo}/issues/{issue_number}/comments',
      { ...repo, issue_number: target.number, body: text },
    );
    return { url: data.html_url };
  };
  // the docs sites of a repository answer in the same thread. Like the branch, the title and the answer name the site only when there are several.
  const site = task.site && isBranchOf(task.branch, task.site) ? task.site : '';
  const where = site ? ` in \`${site}\`` : '';
  if (files.length === 0) return reply(`No docs changed${where}. ${formatResult(result)}`);

  const base = task.target ?? default_branch;
  const title = defuseText(
    `docs${site ? `(${site})` : ''}: ${result.title}`.replace(/\s+/g, ' ').slice(0, 200),
  );
  let reason = `Task: ${task.title}`;
  if (task.thread) reason = `Refs ${issue ? `#${issue}` : task.thread}`;
  else {
    let links = '';
    for (const { repository, range } of [
      { repository: connection.repository, range: task.range },
      ...(task.code ?? []),
    ])
      // the code can be on another host
      if (range && range.from !== range.to && repository.includes('/'))
        links += ` ${new URL(`/${repository}/compare/${range.from}...${range.to}`, html_url)}`;
    if (links) reason = `Changes:${links}`;
  }
  // the reason is of the task, which the agent can't change
  const message = { headline: title, body: `${defuseText(result.summary)}\n\n${reason}` };
  if (!task.pull) {
    const next =
      task.kind === 'init'
        ? 'You can push to this branch, or merge it to start maintaining your docs.'
        : 'You can push to this branch, or comment with `@fumadocs` and what to change.';
    const body = `${reason}\n\n${defuse(formatResult(result))}\n\n${next}`;
    return { url: await openPull(connection, task, { title, body, base }, message, files) };
  }

  await commitPull(connection, task.pull, task.base, base, message, files);
  if (issue) await reply(`Updated the docs${where}: ${result.title}\n\n${formatResult(result)}`);

  const pull_number = task.pull.number;
  const { data: pull } = await octokit.request('GET /repos/{owner}/{repo}/pulls/{pull_number}', {
    ...repo,
    pull_number,
  });
  const update = defuse(`## ${result.title}\n\n${reason}\n\n${formatResult(result)}`);
  const body = `${pull.body ?? ''}\n\n${update}`;
  // GitHub takes no more
  if (!issue && !pull.body?.includes(update) && body.length <= 65_536)
    await octokit.request('PATCH /repos/{owner}/{repo}/pulls/{pull_number}', {
      ...repo,
      pull_number,
      body,
    });
  return { url: pull.html_url };
}

/** @returns the URL of the pull request */
async function openPull(
  connection: Connection,
  { branch, base: sha, draft }: PreparedTask,
  pull: { title: string; body: string; base: string },
  message: CommitMessage,
  files: Result['files'],
): Promise<string> {
  const { octokit, repo } = connection;
  const open = async (draft: boolean) => {
    const { data } = await octokit.request('POST /repos/{owner}/{repo}/pulls', {
      ...repo,
      ...pull,
      head: branch,
      draft,
    });
    return data.html_url;
  };

  await octokit
    .request('POST /repos/{owner}/{repo}/git/refs', { ...repo, ref: `refs/heads/${branch}`, sha })
    .catch((error: Error) => {
      // of an earlier try, only this task has the name
      if (!/reference already exists/i.test(error.message)) throw error;
    });
  try {
    await createCommit(connection, branch, sha, message, files);
    return await open(draft).catch((error: Error) => {
      // private repositories of free plans have no drafts
      if (/draft pull requests are not supported/i.test(error.message)) return open(false);
      throw error;
    });
  } catch (error) {
    // GitHub can still do what a request asks for when it answers with a 5xx or times out
    if (!(error instanceof RequestError) || error.status >= 500) throw error;
    // an earlier try opened it, or GitHub did and lost the answer
    if (/already exists/i.test(error.message)) {
      const { data } = await octokit.request('GET /repos/{owner}/{repo}/pulls', {
        ...repo,
        head: `${repo.owner}:${branch}`,
      });
      if (data[0]) return data[0].html_url;
    } else
      // GitHub refused, and nobody else knows the branch of the task
      await octokit
        .request('DELETE /repos/{owner}/{repo}/git/refs/{ref}', { ...repo, ref: `heads/${branch}` })
        .catch(() => undefined);
    throw error;
  }
}

/** @param ref - a commit, or `heads/<branch>` */
async function commitOf({ octokit, repo }: Connection, ref: string) {
  const { data } = await octokit.request('GET /repos/{owner}/{repo}/commits/{ref}', {
    ...repo,
    ref,
  });
  return data;
}

/** merges the base into an own pull request and commits the edits, creating a merge commit when GitHub reports conflicts */
async function commitPull(
  connection: Connection,
  { number, branch, head, own, conflicts }: NonNullable<Task['pull']>,
  sha: string,
  base: string,
  message: CommitMessage,
  files: Result['files'],
): Promise<void> {
  const { octokit, repo, repository } = connection;
  const { data: pull } = await octokit.request('GET /repos/{owner}/{repo}/pulls/{pull_number}', {
    ...repo,
    pull_number: number,
  });
  if (
    pull.state !== 'open' ||
    pull.head.ref !== branch ||
    branch === base ||
    branch === pull.base.repo.default_branch ||
    !isOwn(pull.head, repository)
  )
    throw new Error(`#${number} was closed or changed during the run, start a new one`);
  if (!own) return createCommit(connection, branch, head, message, files);
  if (pull.base.ref !== base)
    throw new Error(
      `#${number} targets \`${pull.base.ref}\` instead of \`${base}\`, close it or change its base, and run it again`,
    );

  const fullMessage = `${message.headline}\n\n${message.body}`;
  const mergeMessage = `Merge ${sha} into ${branch}`;
  const current = await commitOf(connection, `heads/${branch}`);
  // an earlier try can have created the merge commit and lost the answer
  if (
    current.parents[0]?.sha === head &&
    current.parents[1]?.sha === sha &&
    current.commit.message === fullMessage
  )
    return;
  let { sha: tip, parents, commit: mergeCommit } = current;
  let mergedNow = false;

  // a branch that moved since, by an earlier try or by someone, stays as it is, and the commit of the edits tells which. GitHub has no merge that checks the commit of the branch.
  if (tip === head) {
    // like the run did. Nothing happens when the branch has the base already, and without the permission to change workflows, GitHub refuses a base that changed them.
    let conflicted = false;
    await octokit
      .request('POST /repos/{owner}/{repo}/merges', {
        ...repo,
        base: branch,
        head: sha,
        commit_message: mergeMessage,
      })
      .then(() => {
        mergedNow = true;
      })
      .catch((error: Error) => {
        if (error instanceof RequestError && error.status === 409) conflicted = true;
        else if (!(
          error instanceof RequestError &&
          error.status === 403 &&
          /workflow/i.test(error.message) &&
          !conflicts?.length
        ))
          throw error;
      });
    if (conflicted) return createMergeCommit(connection, branch, head, sha, fullMessage, files);
    ({ sha: tip, parents, commit: mergeCommit } = await commitOf(connection, `heads/${branch}`));
    // an earlier try can have committed the edits on top of its merge
  } else if (parents.length === 1)
    ({ sha: tip, parents, commit: mergeCommit } = await commitOf(connection, parents[0].sha));

  const expected =
    (mergedNow && tip === sha) ||
    (parents[0]?.sha === head && parents[1]?.sha === sha && mergeCommit.message === mergeMessage)
      ? tip
      : head;
  await createCommit(connection, branch, expected, message, files);
}

/** creates a 2-parent merge commit `[head, sha]` with the PR's non-conflicting files on top of `sha` plus the validated edits */
async function createMergeCommit(
  connection: Connection,
  branch: string,
  head: string,
  sha: string,
  message: string,
  files: Result['files'],
): Promise<void> {
  const { octokit, repo } = connection;
  type Entry = { mode: string; type: string; sha: string };
  const readTree = async (commitSha: string) => {
    const { data } = await octokit.request('GET /repos/{owner}/{repo}/git/trees/{tree_sha}', {
      ...repo,
      tree_sha: commitSha,
      recursive: 'true',
    });
    if (data.truncated) throw new Error('the repository has too many files to merge automatically');
    const blobs = new Map<string, Entry>();
    for (const item of data.tree)
      if (item.path && item.sha && item.mode && item.type && item.type !== 'tree')
        blobs.set(item.path, { mode: item.mode, type: item.type, sha: item.sha });
    return { treeSha: data.sha, blobs };
  };
  const { data: compared } = await octokit.request('GET /repos/{owner}/{repo}/compare/{basehead}', {
    ...repo,
    basehead: `${sha}...${head}`,
    per_page: 1,
  });
  const [mb, pr, base] = await Promise.all([
    readTree(compared.merge_base_commit.sha),
    readTree(head),
    readTree(sha),
  ]);
  const same = (a?: Entry, b?: Entry) =>
    a?.sha === b?.sha && a?.mode === b?.mode && a?.type === b?.type;

  const edited = new Set<string>();
  for (const { path } of files) edited.add(path);

  type TreeEntry = {
    path: string;
    mode: '100644' | '100755';
    type: 'blob';
    sha: string | null;
  };
  const removals: TreeEntry[] = [];
  const updates: TreeEntry[] = [];
  const paths = new Set([...mb.blobs.keys(), ...pr.blobs.keys()]);
  for (const path of paths) {
    const inMb = mb.blobs.get(path);
    const inPr = pr.blobs.get(path);
    if (same(inPr, inMb)) continue;
    if (inPr && (inPr.type !== 'blob' || (inPr.mode !== '100644' && inPr.mode !== '100755')))
      throw new Error(`cannot merge automatically: \`${path}\` is not a regular file`);
    if (edited.has(path)) continue;
    const inBase = base.blobs.get(path);
    if (same(inBase, inMb)) {
      if (inPr)
        updates.push({
          path,
          mode: inPr.mode as '100644' | '100755',
          type: 'blob',
          sha: inPr.sha,
        });
      else removals.push({ path, mode: '100644', type: 'blob', sha: null });
    } else if (!same(inBase, inPr))
      throw new Error(`cannot merge automatically: \`${path}\` changed on both branches`);
  }

  for (const { path, content } of files) {
    if (content === null) {
      // GitHub refuses sha: null for a path absent from base_tree
      if (base.blobs.has(path)) removals.push({ path, mode: '100644', type: 'blob', sha: null });
    } else {
      const { data: blob } = await octokit.request('POST /repos/{owner}/{repo}/git/blobs', {
        ...repo,
        content,
        encoding: 'base64',
      });
      const prevMode = pr.blobs.get(path)?.mode ?? base.blobs.get(path)?.mode;
      updates.push({
        path,
        mode: prevMode === '100755' ? '100755' : '100644',
        type: 'blob',
        sha: blob.sha,
      });
    }
  }

  // removals come first so file/directory replacements on base_tree do not collide
  const tree = [...removals, ...updates];
  const treeSha =
    tree.length > 0
      ? (
          await octokit.request('POST /repos/{owner}/{repo}/git/trees', {
            ...repo,
            base_tree: base.treeSha,
            tree,
          })
        ).data.sha
      : base.treeSha;
  const { data: created } = await octokit.request('POST /repos/{owner}/{repo}/git/commits', {
    ...repo,
    message,
    tree: treeSha,
    parents: [head, sha],
  });
  await octokit
    .request('PATCH /repos/{owner}/{repo}/git/refs/{ref}', {
      ...repo,
      ref: `heads/${branch}`,
      sha: created.sha,
      force: false,
    })
    .catch(async (cause: unknown) => {
      const { sha: tip, parents, commit } = await commitOf(connection, `heads/${branch}`);
      if (tip === head) throw cause;
      if (parents[0]?.sha === head && parents[1]?.sha === sha && commit.message === message) return;
      throw new Error(`someone pushed to \`${branch}\` during the run, start a new one`, { cause });
    });
}

interface CommitMessage {
  headline: string;
  body: string;
}

async function createCommit(
  connection: Connection,
  branch: string,
  expectedHeadOid: string,
  message: CommitMessage,
  files: Result['files'],
): Promise<void> {
  const additions: { path: string; contents: string }[] = [];
  const deletions: { path: string }[] = [];
  for (const { path, content } of files)
    if (content === null) deletions.push({ path });
    else additions.push({ path, contents: content });

  await connection.octokit
    .graphql(
      'mutation ($input: CreateCommitOnBranchInput!) { createCommitOnBranch(input: $input) { commit { oid } } }',
      {
        input: {
          branch: { repositoryNameWithOwner: connection.repository, branchName: branch },
          expectedHeadOid,
          message,
          fileChanges: { additions, deletions },
        },
      },
    )
    .catch(async (cause: unknown) => {
      const { sha, parents, commit } = await commitOf(connection, `heads/${branch}`);
      if (sha === expectedHeadOid) throw cause;
      // of an earlier try: runs on a branch take turns, and the commits of people have other messages
      if (
        parents[0]?.sha === expectedHeadOid &&
        commit.message === `${message.headline}\n\n${message.body}`
      )
        return;
      throw new Error(`someone pushed to \`${branch}\` during the run, start a new one`, { cause });
    });
}
