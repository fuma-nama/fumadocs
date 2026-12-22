import { isUtf8 } from 'node:buffer';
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
    async task(issue, others) {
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
      return taskFromEvent(name, event, await readOptions(), others);
    },
    async pull(prefix) {
      const connection = connect(await readOptions());
      const { octokit, repo, repository } = connection;
      // the newest first
      const pages = octokit.paginate.iterator('GET /repos/{owner}/{repo}/pulls', {
        ...repo,
        per_page: 100,
      });
      for await (const { data } of pages)
        for (const { number, head } of data)
          if (head.ref.startsWith(prefix) && isOwn(head, repository))
            return { number, branch: head.ref, head: await tip(connection, head), own: true };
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

/** The commit of a branch. `GET /pulls` can lag behind for the head, and keeps an old one for the base. */
async function tip(connection: Connection, { ref, sha }: { ref: string; sha: string }) {
  try {
    return (await commitOf(connection, `heads/${ref}`)).sha;
  } catch (error) {
    // the branch was deleted
    if (error instanceof RequestError && [404, 422].includes(error.status)) return sha;
    throw error;
  }
}

const user = z.object({ login: z.string(), type: z.string().optional() });
const location = z.object({
  path: z.string().optional(),
  line: z.number().nullish(),
  original_line: z.number().nullish(),
  start_line: z.number().nullish(),
  original_start_line: z.number().nullish(),
});
const commentSchema = location.extend({
  id: z.number(),
  body: z.string(),
  user: user.nullish(),
  pull_request_review_id: z.number().nullish(),
  in_reply_to_id: z.number().optional(),
  diff_hunk: z.string().optional(),
});

/** what we read of an event, the rest can be private. See https://docs.github.com/en/webhooks/webhook-events-and-payloads */
export const eventSchema = z.object({
  action: z.string().optional(),
  before: z.string().optional(),
  after: z.string().optional(),
  issue: z.object({ number: z.number(), state: z.string().optional() }).optional(),
  pull_request: z.object({ number: z.number() }).optional(),
  label: z.object({ name: z.string() }).optional(),
  comment: commentSchema.optional(),
  review: z
    .object({
      id: z.number(),
      body: z.string().nullish(),
      user: user.nullish(),
      /** Requests captured at submission, before a queued run starts. */
      comments: z.array(commentSchema).optional(),
    })
    .optional(),
  sender: user.optional(),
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

/**
 * Asks GitHub whether an event may start a run: someone who can write to the repository has to ask for it.
 *
 * @returns the event with all comments of its review, `undefined` when it starts none
 */
export async function authorizeRequest(
  name: string,
  event: GitHubEvent,
  options: GitHubOptions,
): Promise<GitHubEvent | undefined> {
  if (event.review) {
    if (
      !event.pull_request ||
      event.comment ||
      (name !== 'pull_request_review' &&
        !(name === 'pull_request_review_comment' && event.review.comments))
    )
      return;
  } else if (event.pull_request) {
    if (!event.comment || name !== 'pull_request_review_comment') return;
  } else if (!event.issue || name !== (event.comment ? 'issue_comment' : 'issues')) return;
  const { action, issue, pull_request: pull, comment, review, sender, label } = event;
  // like an app that labels the issues of strangers
  if (!sender || sender.type === 'Bot') return;
  const author = (comment ?? review)?.user;
  if (author !== undefined && author?.login !== sender.login) return;
  if (comment) {
    if (action !== 'created' || !mentions(comment.body)) return;
  } else if (review) {
    if (!review.comments && (action !== 'submitted' || !mentions(review.body ?? ''))) return;
  } else if (action !== 'labeled' || (label && label.name !== 'docs') || issue?.state === 'closed')
    return;

  const { octokit, repo } = connect(options);
  const { data } = await octokit.request(
    'GET /repos/{owner}/{repo}/collaborators/{username}/permission',
    { ...repo, username: sender.login },
  );
  if (data.permission !== 'admin' && data.permission !== 'write') return;

  // GitHub sends an event for a review, and one for each of its comments: only one can start a run
  const review_id = review?.id ?? comment?.pull_request_review_id;
  if (!pull || !review_id || review?.comments) return event;
  const params = { ...repo, pull_number: pull.number, review_id };
  const [lines, summary] = await Promise.all([
    octokit.paginate('GET /repos/{owner}/{repo}/pulls/{pull_number}/reviews/{review_id}/comments', {
      ...params,
      per_page: 100,
    }),
    review ??
      octokit
        .request('GET /repos/{owner}/{repo}/pulls/{pull_number}/reviews/{review_id}', params)
        .then(({ data }) => data),
  ]);
  const all: z.infer<typeof commentSchema>[] = [];
  const asking: typeof all = [];
  for (const line of lines) {
    if (line.user?.login !== sender.login) continue;
    const own = commentSchema.parse(line);
    all.push(own);
    if (mentions(own.body)) asking.push(own);
  }
  const { body } = summary;
  // a summary asks about all comments
  const comments = body && mentions(body) ? all : asking;
  // the first comment that asks starts it, or else the summary. The list can lag behind.
  if (asking.length > 0 ? asking[0].id !== comment?.id : comment && comments === all) return;
  // the answer goes to its thread
  if (comment && comments === asking && asking.length < 2)
    return { ...event, comment: { ...comment, pull_request_review_id: undefined } };
  return {
    ...event,
    comment: undefined,
    review: { id: review_id, body, user: sender, comments },
  };
}

/**
 * Whether a request is about a docs site: a comment on a line is about the site of its file, and other requests are about every site.
 *
 * @param others - the folders of the other docs sites of the repository
 */
export function isAbout({ comment, review }: GitHubEvent, others: string[]): boolean {
  const here = (path?: string) => !path || !others.some((dir) => path.startsWith(`${dir}/`));
  if (review) {
    if (!review.comments || mentions(review.body ?? '')) return true;
    return review.comments.some(({ path }) => here(path));
  }
  // its review can ask about other sites too, only `authorizeRequest()` can tell
  return !!comment?.pull_request_review_id || here(comment?.path);
}

/** adds an eyes reaction to the comments or the labeled issue that started a run */
export async function acknowledge(
  { issue, comment, review }: GitHubEvent,
  options: GitHubOptions,
): Promise<void> {
  const { octokit, repo } = connect(options);
  if (review || comment?.path) {
    for (const { id } of review?.comments ?? (comment ? [comment] : []))
      await octokit.request('POST /repos/{owner}/{repo}/pulls/comments/{comment_id}/reactions', {
        ...repo,
        comment_id: id,
        content: 'eyes',
      });
  } else if (comment)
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
  event?: GitHubEvent,
): Promise<Task | undefined> {
  const { octokit, repo } = connection;
  const { data: issue } = await octokit.request('GET /repos/{owner}/{repo}/issues/{issue_number}', {
    ...repo,
    issue_number: number,
  });
  if (issue.pull_request) return pullTask(connection, number, event);
  if (event?.label && issue.state === 'closed') return;
  return {
    id: `issue-${number}`,
    title: issue.title,
    request: await describeThread(connection, issue, false, event),
    thread: issue.html_url,
  };
}

async function pullTask(
  connection: Connection,
  number: number,
  event?: GitHubEvent,
): Promise<Task | undefined> {
  const { octokit, repo, repository } = connection;
  const { data: pull } = await octokit.request('GET /repos/{owner}/{repo}/pulls/{pull_number}', {
    ...repo,
    pull_number: number,
  });
  // the docs of a merged one can still be missing
  if (event && pull.state === 'closed' && !pull.merged) return;
  const { head, base } = pull;
  const openOwn = pull.state === 'open' && isOwn(head, repository);
  const [baseSha, headSha] = await Promise.all([
    tip(connection, base),
    openOwn ? tip(connection, head) : head.sha,
  ]);
  const reviewComment = rootOf(event?.comment);
  return {
    id: `pr-${number}`,
    title: pull.title,
    request: await describeThread(connection, pull, true, event),
    range: { from: base.sha, to: headSha },
    kind: openOwn && head.ref.startsWith(`${branchPrefix}upgrade.`) ? 'upgrade' : undefined,
    base: baseSha,
    target: base.ref,
    // the branches of forks can't be pushed to
    fork: pull.state === 'open' && !openOwn ? number : undefined,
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

/**
 * the task of a webhook or GitHub Actions event, `undefined` when it asks for nothing
 *
 * @param others - the folders of the other docs sites of the repository
 */
export async function taskFromEvent(
  name: string,
  event: GitHubEvent,
  options: GitHubOptions,
  others: string[] = [],
): Promise<Task | undefined> {
  switch (name) {
    case 'push':
      if (!event.before || !event.after) return;
      return changesTask({ from: event.before, to: event.after });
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
  const request = await authorizeRequest(name, event, options);
  if (!request || !isAbout(request, others)) return;
  const connection = connect(options);
  if (request.pull_request) return pullTask(connection, request.pull_request.number, request);
  if (request.issue) return issueTask(connection, request.issue.number, request);
}

/** characters of the comments that the agent gets, the newest ones */
const maxComments = 60_000;

async function describeThread(
  { octokit, repo }: Connection,
  { number, title, body }: { number: number; title: string; body?: string | null },
  isPull: boolean,
  { comment: request, review }: GitHubEvent = {},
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
  const requests = review?.comments ?? (request?.path ? [request] : []);
  const requestedLines = new Set(requests.map(({ id }) => id));
  const issueComment = request?.path ? undefined : request;
  let shown = '';
  let older = 0;
  for (const comment of comments) {
    if (!comment.body) continue;
    // IDs can coincide across GitHub's three comment tables.
    if ('path' in comment) {
      if (requestedLines.has(Number(comment.id))) continue;
    } else if (comment.id === ('submitted_at' in comment ? review?.id : issueComment?.id)) continue;
    if (shown.length >= maxComments) {
      older++;
      continue;
    }
    let author = comment.user?.login ?? 'a deleted user';
    if ('path' in comment) author += ` on ${place(comment)}`;
    shown = `\n\n### Comment of ${author}\n\n${comment.body}${shown}`;
  }

  let out = `## #${number}: ${title}\n\n${body ?? ''}`;
  if (older > 0) out += `\n\n(${older} older comments left out)`;
  out += shown;
  if (!request && !review) return out;

  out += '\n\n## The request of a maintainer';
  const summary = review?.body ?? issueComment?.body;
  if (summary) out += `\n\n${summary}`;
  for (const line of requests) {
    out += `\n\n${line.body}`;
    if (line.path) out += `\n\nIt is on ${place(line)}:\n\n${line.diff_hunk ?? ''}`;
  }
  return out;
}

function place(comment: z.infer<typeof location>) {
  const { path } = comment;
  const line = comment.line ?? comment.original_line;
  const start = comment.start_line ?? comment.original_start_line;
  return !line ? path : start ? `${path} lines ${start}-${line}` : `${path} line ${line}`;
}

const rootOf = (comment: GitHubEvent['comment']) =>
  comment?.path ? (comment.in_reply_to_id ?? comment.id) : undefined;

/** Answers an authorized request even when the run couldn't prepare a task. */
export async function replyToRequest(
  event: GitHubEvent,
  body: string,
  options: GitHubOptions,
): Promise<void> {
  const target = event.issue ?? event.pull_request;
  if (target)
    await postReply(
      connect(options),
      { number: target.number, reviewComment: rootOf(event.comment) },
      body,
    );
}

async function postReply(
  { octokit, repo }: Connection,
  target: ReturnType<typeof threadOf>,
  body: string,
): Promise<Published | undefined> {
  if (!target) return;
  const text = defuse(body);
  if (target.reviewComment) {
    try {
      const { data } = await octokit.request(
        'POST /repos/{owner}/{repo}/pulls/{pull_number}/comments/{comment_id}/replies',
        {
          ...repo,
          pull_number: target.number,
          comment_id: target.reviewComment,
          body: text,
        },
      );
      return { url: data.html_url };
    } catch (error) {
      // the review comment was deleted during the run
      if (!(error instanceof RequestError && error.status === 404)) throw error;
    }
  }
  const { data } = await octokit.request(
    'POST /repos/{owner}/{repo}/issues/{issue_number}/comments',
    { ...repo, issue_number: target.number, body: text },
  );
  return { url: data.html_url };
}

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
  const reply = (body: string) => postReply(connection, target, body);
  // the docs sites of a repository answer in the same thread. Like the branch, the title and the answer name the site only when there are several.
  const site = task.site && isBranchOf(task.branch, task.site) ? task.site : '';
  const where = site ? ` in \`${site}\`` : '';
  if (task.fork)
    return reply(
      `This PR comes from a fork. I can't push to it. Apply these suggestions${where} on the contributor's branch, or ask again after merge.\n\n${formatResult(result)}`,
    );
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

const stale = (branch: string, cause?: unknown) =>
  new Error(`someone pushed to \`${branch}\` during the run, start a new one`, { cause });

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
  if (own && pull.base.ref !== base)
    throw new Error(
      `#${number} targets \`${pull.base.ref}\` instead of \`${base}\`, close it or change its base, and run it again`,
    );

  let tip = await commitOf(connection, `heads/${branch}`);
  // an earlier try made it and lost the answer
  if (tip.sha !== head && tip.commit.message === textOf(message)) return;
  if (conflicts?.length) {
    const isPushed = tip.sha !== head;
    if (isPushed && (await overlaps(connection, `${head}...${tip.sha}`, files)))
      throw stale(branch);
    const merge = await createMergeCommit(connection, [head, sha], message, files);
    if (isPushed) {
      // GitHub merges it with what people pushed. It takes no expected head, so an edit of the same file that arrives only now stays too, unless it conflicts.
      await octokit
        .request('POST /repos/{owner}/{repo}/merges', {
          ...repo,
          base: branch,
          head: merge,
          commit_message: textOf(message),
        })
        .catch((error: unknown) => {
          throw error instanceof RequestError && error.status === 409
            ? stale(branch, error)
            : error;
        });
      return;
    }
    await octokit
      .request('PATCH /repos/{owner}/{repo}/git/refs/{ref}', {
        ...repo,
        ref: `heads/${branch}`,
        sha: merge,
        force: false,
      })
      .catch(async (cause: unknown) => {
        const { sha } = await commitOf(connection, `heads/${branch}`);
        if (sha === merge) return;
        throw sha === head ? cause : stale(branch, cause);
      });
    return;
  }

  const mergeMessage = `Merge ${sha} into ${branch}`;
  /** the commit that the base was merged into, by this try or an earlier one */
  const mergedInto = ({ parents, commit }: typeof tip) =>
    parents[1]?.sha === sha && commit.message === mergeMessage ? parents[0].sha : undefined;
  const pushed = (tip.sha !== head && mergedInto(tip)) || tip.sha;
  // what people pushed during the run stays, as long as it's in other files
  if (pushed !== head && (await overlaps(connection, `${head}...${pushed}`, files)))
    throw stale(branch);
  if (own && tip.sha === pushed) {
    // Like the run did. Nothing happens when the branch has the base already.
    try {
      await octokit.request('POST /repos/{owner}/{repo}/merges', {
        ...repo,
        base: branch,
        head: sha,
        commit_message: mergeMessage,
      });
    } catch (error) {
      if (!(error instanceof RequestError)) throw error;
      if (error.status === 409 && pushed !== head) throw stale(branch, error);
      // without the permission to change workflows, GitHub refuses a base that changed them
      if (error.status !== 403 || !/workflow/i.test(error.message)) throw error;
    }
    tip = await commitOf(connection, `heads/${branch}`);
    if (tip.sha !== pushed && mergedInto(tip) !== pushed) throw stale(branch);
  }
  await createCommit(connection, branch, tip.sha, message, files);
}

/** whether commits changed some of the files, or replaced the ones before them */
async function overlaps(
  { octokit, repo }: Connection,
  basehead: string,
  files: Result['files'],
): Promise<boolean> {
  const { data } = await octokit.request('GET /repos/{owner}/{repo}/compare/{basehead}', {
    ...repo,
    basehead,
  });
  const { status, files: changed = [] } = data;
  // GitHub lists no more
  if (status !== 'ahead' || changed.length >= 300) return true;
  const paths = new Set<string | undefined>();
  for (const { filename, previous_filename } of changed) paths.add(filename).add(previous_filename);
  return files.some(({ path }) => paths.has(path));
}

/**
 * Merges the base with its conflicts resolved: `files` is all that the pull request changes in it.
 *
 * @returns the commit, which is on no branch yet
 */
async function createMergeCommit(
  connection: Connection,
  parents: [head: string, base: string],
  message: CommitMessage,
  files: Result['files'],
): Promise<string> {
  const { octokit, repo } = connection;
  const tree: ({ path: string; mode: '100644' | '100755'; type: 'blob' } & (
    | { sha: string | null }
    | { content: string }
  ))[] = [];
  for (const { path, content, executable } of files) {
    const mode = executable ? '100755' : '100644';
    if (content === null) {
      // first, a folder can take the place of a file
      tree.unshift({ path, mode, type: 'blob', sha: null });
      continue;
    }
    const bytes = Buffer.from(content, 'base64');
    // Octokit waits a second between writes, so only binary files get their own
    if (isUtf8(bytes)) {
      tree.push({ path, mode, type: 'blob', content: bytes.toString() });
      continue;
    }
    const { data } = await octokit.request('POST /repos/{owner}/{repo}/git/blobs', {
      ...repo,
      content,
      encoding: 'base64',
    });
    tree.push({ path, mode, type: 'blob', sha: data.sha });
  }
  const base = await commitOf(connection, parents[1]);
  const { data: created } = await octokit.request('POST /repos/{owner}/{repo}/git/trees', {
    ...repo,
    base_tree: base.commit.tree.sha,
    tree,
  });
  const { data: merge } = await octokit.request('POST /repos/{owner}/{repo}/git/commits', {
    ...repo,
    message: textOf(message),
    tree: created.sha,
    parents,
  });
  return merge.sha;
}

interface CommitMessage {
  headline: string;
  body: string;
}

const textOf = ({ headline, body }: CommitMessage) => `${headline}\n\n${body}`;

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
      if (parents[0]?.sha === expectedHeadOid && commit.message === textOf(message)) return;
      throw stale(branch, cause);
    });
}
