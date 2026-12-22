import type { GitHubOptions } from '../github';
import { branchPrefix, type Range, type Task } from '../task';
import { connect, type Connection, isOwn, threadOf, tip } from './client';
import {
  authorizeRequest,
  type Comment,
  type GitHubEvent,
  isAbout,
  linesOf,
  rootOf,
} from './event';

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

/** anyone can write it, so a heading in it can't look like the request of a maintainer */
const quote = (text: string) => `> ${text.replace(/\r\n?|\n/g, '\n> ')}`;

/** characters of the comments that the agent gets, the newest ones */
const maxComments = 60_000;

async function describeThread(
  { octokit, repo }: Connection,
  { number, title, body }: { number: number; title: string; body?: string | null },
  isPull: boolean,
  event: GitHubEvent = {},
): Promise<string> {
  const list = { ...repo, per_page: 100 };
  const pull = { ...list, pull_number: number };
  const [thread, lines, reviews, own] = await Promise.all([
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
    // `GET /user` isn't for apps
    octokit
      .graphql<{ viewer: { databaseId: number } }>('query { viewer { databaseId } }')
      .then(({ viewer }) => viewer.databaseId)
      .catch(() => undefined),
  ]);

  const { comment, review } = event;
  const issueComment = comment?.path ? undefined : comment;
  const requestedLines = linesOf(event);
  const requestedIds = new Set<number>();
  for (const { id } of requestedLines) requestedIds.add(id);

  const comments: { date: string; text: string }[] = [];
  const add = (
    date: string | undefined,
    {
      user,
      body,
    }: {
      user: { login: string; id: number | bigint; type: string } | null;
      body?: string | null;
    },
    where = '',
  ) => {
    if (!body) return;
    // with the token of a person, their own comments look the same
    const isAgent = user?.type === 'Bot' && user.id === own;
    const author = isAgent ? 'Your comment' : `Comment of ${user?.login ?? 'a deleted user'}`;
    const text = `\n\n### ${author}${where}\n\n${quote(body)}`;
    comments.push({ date: date ?? '', text });
  };
  // the request comes last. IDs can coincide across GitHub's three comment tables.
  for (const item of thread) if (item.id !== issueComment?.id) add(item.created_at, item);
  for (const item of lines)
    if (!requestedIds.has(Number(item.id))) add(item.created_at, item, ` on ${place(item)}`);
  for (const item of reviews) if (item.id !== review?.id) add(item.submitted_at, item);
  comments.sort((a, b) => b.date.localeCompare(a.date));

  let shown = '';
  let older = 0;
  for (const { text } of comments)
    if (shown.length < maxComments) shown = text + shown;
    else older++;

  let out = `## #${number}: ${title}\n\n${body ? quote(body) : ''}`;
  if (older > 0) out += `\n\n(${older} older comments left out)`;
  out += shown;
  if (!comment && !review) return out;

  out += '\n\n## The request of a maintainer';
  const summary = review?.body ?? issueComment?.body;
  if (summary) out += `\n\n${summary}`;
  for (const line of requestedLines) {
    out += `\n\n${line.body}`;
    if (line.path) out += `\n\nIt is on ${place(line)}:\n\n${line.diff_hunk ?? ''}`;
  }
  return out;
}

function place({
  path,
  line,
  original_line,
  start_line,
  original_start_line,
}: Pick<Comment, 'path' | 'line' | 'original_line' | 'start_line' | 'original_start_line'>) {
  const end = line ?? original_line;
  const start = start_line ?? original_start_line;
  return !end ? path : start ? `${path} lines ${start}-${end}` : `${path} line ${end}`;
}
