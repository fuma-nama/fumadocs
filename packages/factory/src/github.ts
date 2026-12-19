import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import { Octokit } from '@octokit/core';
import { paginateRest } from '@octokit/plugin-paginate-rest';
import { retry } from '@octokit/plugin-retry';
import { throttling } from '@octokit/plugin-throttling';
import { RequestError } from '@octokit/request-error';
import type { Nodes } from 'mdast';
import { remark } from 'remark';
import { z } from 'zod';
import { openGit, repositoryOf } from './git';
import { defuse, defuseText } from './markdown';
import { formatResult, type Platform, type Published } from './platform';
import { branchPrefix, type PreparedTask, type Range, type Result, type Task } from './task';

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
        const [, name, number] =
          /^(?:#|https:\/\/([^/]+\/[^/]+\/[^/]+)\/(?:issues|pull)\/)?(\d+)$/.exec(issue) ?? [];
        if (!number) return;
        const options = await readOptions();
        // another platform can know the issue of another repository, or of another GitHub
        const host = new URL(options.url ?? 'https://api.github.com').host.replace(/^api\./, '');
        if (name && name.toLowerCase() !== `${host}/${options.repository}`.toLowerCase()) return;
        return issueTask(connect(options), Number(number));
      }
      const { GITHUB_EVENT_NAME: name, GITHUB_EVENT_PATH: file } = env;
      if (!name || !file) return;
      const event = eventSchema.parse(JSON.parse(await fs.readFile(file, 'utf8')));
      return taskFromEvent(name, event, await readOptions());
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

/** whether a branch is in the repository itself. The types don't know that the repository of a deleted fork is `null`. */
const isOwn = ({ repo }: { repo: { full_name: string } | null }, repository: string) =>
  repo?.full_name === repository;

/** what we read of an event, the rest can be private. See https://docs.github.com/en/webhooks/webhook-events-and-payloads */
export const eventSchema = z.object({
  action: z.string().optional(),
  before: z.string().optional(),
  after: z.string().optional(),
  issue: z.object({ number: z.number() }).optional(),
  pull_request: z.object({ number: z.number() }).optional(),
  comment: z
    .object({
      id: z.number(),
      body: z.string(),
      /** of review comments */
      path: z.string().optional(),
      line: z.number().nullish(),
      diff_hunk: z.string().optional(),
    })
    .optional(),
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

/** whether someone who can push asks for the factory, with a comment or a label */
export async function isRequest(
  { action, issue, comment, sender }: GitHubEvent,
  options: GitHubOptions,
): Promise<boolean> {
  // like an app that labels the issues of strangers
  if (!sender || sender.type === 'Bot') return false;
  // quotes of others and code don't, nor do the packages of `@fumadocs/*`
  const mentions = (node: Nodes): boolean =>
    node.type === 'text'
      ? /(?<![\w/@])@fumadocs(?![\w/-])/i.test(node.value)
      : node.type !== 'blockquote' && 'children' in node && node.children.some(mentions);
  const asks = comment
    ? action === 'created' && mentions(remark().parse(comment.body))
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

async function issueTask(
  connection: Connection,
  number: number,
  comment?: GitHubEvent['comment'],
): Promise<Task> {
  const { octokit, repo } = connection;
  const { data: issue } = await octokit.request('GET /repos/{owner}/{repo}/issues/{issue_number}', {
    ...repo,
    issue_number: number,
  });
  if (issue.pull_request) return pullTask(connection, number, comment);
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
): Promise<Task> {
  const { octokit, repo, repository } = connection;
  const { data: pull } = await octokit.request('GET /repos/{owner}/{repo}/pulls/{pull_number}', {
    ...repo,
    pull_number: number,
  });
  const { head, base } = pull;
  return {
    id: `pr-${number}`,
    title: pull.title,
    request: await describeThread(connection, pull, true, comment),
    range: { from: base.sha, to: head.sha },
    // the branches of forks can't be pushed to
    pull:
      pull.state === 'open' && isOwn(head, repository)
        ? { number, branch: head.ref, head: head.sha, own: head.ref.startsWith(branchPrefix) }
        : undefined,
    thread: pull.html_url,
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
  const { comment, issue, pull_request: pull } = event;
  switch (name) {
    case 'push':
      if (!event.before || !event.after) return;
      return changesTask({ from: event.before, to: event.after });
    case 'issues':
    case 'issue_comment':
    case 'pull_request_review_comment': {
      if (!(await isRequest(event, options))) return;
      const connection = connect(options);
      if (comment && pull) return pullTask(connection, pull.number, comment);
      if (!issue) return;
      return issueTask(connection, issue.number, comment);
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
): Promise<string> {
  const list = { ...repo, per_page: 100 };
  const thread = await octokit.paginate(
    'GET /repos/{owner}/{repo}/issues/{issue_number}/comments',
    { ...list, issue_number: number },
  );
  const pull = { ...list, pull_number: number };
  const lines = isPull
    ? await octokit.paginate('GET /repos/{owner}/{repo}/pulls/{pull_number}/comments', pull)
    : [];
  const reviews = isPull
    ? await octokit.paginate('GET /repos/{owner}/{repo}/pulls/{pull_number}/reviews', pull)
    : [];
  const comments = [...thread, ...lines, ...reviews];
  const date = (comment: (typeof comments)[number]) =>
    ('created_at' in comment ? comment.created_at : comment.submitted_at) ?? '';
  comments.sort((a, b) => date(b).localeCompare(date(a)));
  let shown = '';
  let older = 0;
  for (const comment of comments) {
    // most reviews are only comments on lines
    if (comment.id === request?.id || !comment.body) continue;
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
 * Commits the edits of a run to its pull request, or opens one. No commit is ever overwritten, a branch that someone else pushed to is left as it is, and the URL is only returned for a branch with exactly these edits.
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
  const issue = task.thread?.startsWith(`${html_url}/`) ? /\d+$/.exec(task.thread)?.[0] : undefined;
  const reply = async (body: string) => {
    if (!issue) return;
    const { data } = await octokit.request(
      'POST /repos/{owner}/{repo}/issues/{issue_number}/comments',
      { ...repo, issue_number: Number(issue), body: defuse(body) },
    );
    return { url: data.html_url };
  };
  if (files.length === 0) return reply(`No docs changed. ${formatResult(result)}`);

  const base = task.target ?? default_branch;
  const title = defuseText(`docs: ${result.title}`.replace(/\s+/g, ' ').slice(0, 200));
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
  const message = {
    headline: title,
    body: defuseText(`${result.summary}\n\n${reason}`, issue),
  };
  if (!task.pull) {
    const body = defuse(
      `${reason}\n\n${formatResult(result)}\n\nYou can push to this branch, or comment with \`@fumadocs\` and what to change.`,
      issue,
    );
    return { url: await openPull(connection, task, { title, body, base }, message, files) };
  }

  const head = await mergeBase(connection, task.pull, task.base, base);
  await createCommit(connection, task.pull.branch, head, message, files);
  if (issue) await reply(`Updated the docs: ${result.title}\n\n${formatResult(result)}`);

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
  let commit: string | undefined;
  try {
    commit = await createCommit(connection, branch, sha, message, files);
    return await open(draft).catch((error: Error) => {
      // private repositories of free plans have no drafts
      if (/draft pull requests are not supported/i.test(error.message)) return open(false);
      throw error;
    });
  } catch (error) {
    // GitHub can open it and lose the answer, or an earlier try opened it
    const { data } = await octokit
      .request('GET /repos/{owner}/{repo}/pulls', { ...repo, head: `${repo.owner}:${branch}` })
      .catch(() => Promise.reject(error));
    if (commit && data[0]?.head.sha === commit) return data[0].html_url;
    // only a branch with nothing of others goes, GitHub has no deletion that checks its commit
    const tip = await tipOf(connection, branch).catch(() => undefined);
    if (tip && (tip.sha === sha || tip.sha === commit))
      await octokit
        .request('DELETE /repos/{owner}/{repo}/git/refs/{ref}', { ...repo, ref: `heads/${branch}` })
        .catch(() => undefined);
    throw error;
  }
}

async function tipOf({ octokit, repo }: Connection, branch: string) {
  const { data } = await octokit.request('GET /repos/{owner}/{repo}/commits/{ref}', {
    ...repo,
    ref: `heads/${branch}`,
  });
  return data;
}

/** @returns the commit to add the edits to */
async function mergeBase(
  connection: Connection,
  { number, branch, head, own }: NonNullable<Task['pull']>,
  sha: string,
  base: string,
): Promise<string> {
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
  if (!own) return head;
  if (pull.base.ref !== base)
    throw new Error(
      `#${number} targets \`${pull.base.ref}\` instead of \`${base}\`, close it or change its base, and run it again`,
    );

  let { sha: tip, parents } = await tipOf(connection, branch);
  // a branch that moved since, by an earlier try or by someone, stays as it is, and the commit of the edits tells which. GitHub has no merge that checks the commit of the branch.
  if (tip === head) {
    // like the run did. Nothing happens when the branch has the base already, and without the permission to change workflows, GitHub refuses a base that changed them.
    await octokit
      .request('POST /repos/{owner}/{repo}/merges', { ...repo, base: branch, head: sha })
      .catch((error: Error) => {
        if (!(error instanceof RequestError && error.status === 403)) throw error;
      });
    ({ sha: tip, parents } = await tipOf(connection, branch));
  }
  return parents[0]?.sha === head && parents[1]?.sha === sha ? tip : head;
}

interface CommitMessage {
  headline: string;
  body: string;
}

/** @returns the commit */
async function createCommit(
  connection: Connection,
  branch: string,
  expectedHeadOid: string,
  message: CommitMessage,
  files: Result['files'],
): Promise<string> {
  const additions: { path: string; contents: string }[] = [];
  const deletions: { path: string }[] = [];
  for (const { path, content } of files)
    if (content === null) deletions.push({ path });
    else additions.push({ path, contents: content });

  return connection.octokit
    .graphql<{ createCommitOnBranch: { commit: { oid: string } } }>(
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
    .then((data) => data.createCommitOnBranch.commit.oid)
    .catch(async (cause: unknown) => {
      const { sha, files: changed = [] } = await tipOf(connection, branch);
      if (sha === expectedHeadOid) throw cause;
      // an earlier try made it when the commit has exactly these edits, by the Git ids of their contents
      const blobs = new Map<string, string | null>();
      for (const { filename, previous_filename, status, sha } of changed) {
        if (status === 'renamed' && previous_filename) blobs.set(previous_filename, null);
        blobs.set(filename, status === 'removed' ? null : sha);
      }
      if (
        blobs.size === files.length &&
        files.every(
          ({ path, content }) => blobs.get(path) === (content === null ? null : blobOf(content)),
        )
      )
        return sha;
      throw new Error(`someone pushed to \`${branch}\` during the run, start a new one`, { cause });
    });
}

function blobOf(base64: string): string {
  const bytes = Buffer.from(base64, 'base64');
  return createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
}
