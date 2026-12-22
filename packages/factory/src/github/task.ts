import type { z } from 'zod';
import type { GitHubOptions } from '../github';
import { branchPrefix, type Range, type Task } from '../task';
import { connect, type Connection, isOwn, threadOf, tip } from './client';
import { authorizeRequest, type GitHubEvent, isAbout, type location, rootOf } from './event';

/** @param issue - the number, `#12` or the URL */
export async function taskFromIssue(
  issue: string,
  options: GitHubOptions,
): Promise<Task | undefined> {
  const connection = connect(options);
  if (!issue.startsWith('https:')) return issueTask(connection, Number(issue.replace('#', '')));
  const { octokit, repo } = connection;
  const { data } = await octokit.request('GET /repos/{owner}/{repo}', repo);
  // another platform can know the issue of another repository, or of another GitHub
  const thread = threadOf(issue, data.html_url);
  if (thread) return issueTask(connection, thread.number);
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
