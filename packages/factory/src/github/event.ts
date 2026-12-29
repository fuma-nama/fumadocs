import { z } from 'zod';
import type { GitHubOptions } from '../github';
import { mentions } from '../markdown';
import { connect, postReply } from './client';

const user = z.object({ login: z.string(), type: z.string().optional() });
const commentSchema = z.object({
  id: z.number(),
  body: z.string(),
  user: user.nullish(),
  pull_request_review_id: z.number().nullish(),
  in_reply_to_id: z.number().optional(),
  /** only of comments on the diff, like the rest */
  path: z.string().optional(),
  line: z.number().nullish(),
  original_line: z.number().nullish(),
  start_line: z.number().nullish(),
  original_start_line: z.number().nullish(),
  diff_hunk: z.string().optional(),
});

export type Comment = z.infer<typeof commentSchema>;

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
  /** the cron expression that started it */
  schedule: z.string().optional(),
  inputs: z
    .object({
      since: z.string().optional(),
      upgrade: z.union([z.boolean(), z.string()]).optional(),
      job: z.string().optional(),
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

/** the comments on the diff that a request is about, a single one or those of a review */
export const linesOf = ({ comment, review }: GitHubEvent): Comment[] =>
  review?.comments ?? (comment?.path ? [comment] : []);

/** whether an event asks for a run, by anyone */
function isRequest(
  name: string,
  { action, issue, pull_request: pull, comment, review, label }: GitHubEvent,
): boolean {
  const asksInComment = () => action === 'created' && !!comment && mentions(comment.body);
  switch (name) {
    case 'issues':
      return (
        !!issue &&
        action === 'labeled' &&
        (!label || label.name === 'docs') &&
        issue.state !== 'closed'
      );
    case 'issue_comment':
      return !!issue && asksInComment();
    case 'pull_request_review':
      return !!pull && action === 'submitted' && mentions(review?.body ?? '');
    case 'pull_request_review_comment':
      // `authorizeRequest()` replaced the comment with the ones of its review before
      return !!pull && (!!review?.comments || asksInComment());
  }
  return false;
}

/**
 * Asks GitHub whether an event may start a run: someone who can write to the repository has to ask for it.
 *
 * @returns the event with all comments of its review, `undefined` when it starts none. It can be authorized again later.
 */
export async function authorizeRequest(
  name: string,
  event: GitHubEvent,
  options: GitHubOptions,
): Promise<GitHubEvent | undefined> {
  const { pull_request: pull, comment, review, sender } = event;
  // like an app that labels the issues of strangers
  if (!sender || sender.type === 'Bot') return;
  const author = (comment ?? review)?.user;
  if (author !== undefined && author?.login !== sender.login) return;
  if (!isRequest(name, event)) return;

  const { octokit, repo } = connect(options);
  const { data } = await octokit.request(
    'GET /repos/{owner}/{repo}/collaborators/{username}/permission',
    { ...repo, username: sender.login },
  );
  if (data.permission !== 'admin' && data.permission !== 'write') return;

  const review_id = review?.id ?? comment?.pull_request_review_id;
  if (!pull || !review_id || review?.comments) return event;
  const params = { ...repo, pull_number: pull.number, review_id };
  const [lines, { body }] = await Promise.all([
    octokit.paginate('GET /repos/{owner}/{repo}/pulls/{pull_number}/reviews/{review_id}/comments', {
      ...params,
      per_page: 100,
    }),
    review ??
      octokit
        .request('GET /repos/{owner}/{repo}/pulls/{pull_number}/reviews/{review_id}', params)
        .then(({ data }) => data),
  ]);
  const comments: Comment[] = [];
  const asking: Comment[] = [];
  for (const line of lines) {
    if (line.user?.login !== sender.login) continue;
    const own = commentSchema.parse(line);
    comments.push(own);
    if (mentions(own.body)) asking.push(own);
  }
  // a summary asks about all comments
  const asksAll = mentions(body ?? '');
  // GitHub sends an event for a review, and one for each of its comments. Only one starts a run: the first comment that asks, or else the summary. When the list lags behind, it can miss the comment.
  if (asking[0]?.id !== comment?.id && (asking.length > 0 || asksAll)) return;
  // the answer goes to its thread
  if (comment && !asksAll && asking.length < 2)
    return { ...event, comment: { ...comment, pull_request_review_id: undefined } };
  return {
    ...event,
    comment: undefined,
    review: { id: review_id, body, user: sender, comments: asksAll ? comments : asking },
  };
}

/**
 * Whether a request is about a docs site: a comment on a line is about the site of its file, and other requests are about every site.
 *
 * @param others - the folders of the other docs sites of the repository
 */
export function isAbout(event: GitHubEvent, others: string[]): boolean {
  const { comment, review } = event;
  // its review can ask about other sites too, only `authorizeRequest()` can tell
  if (comment?.pull_request_review_id || mentions(review?.body ?? '')) return true;
  const lines = linesOf(event);
  return (
    lines.length === 0 ||
    lines.some(({ path }) => !path || !others.some((dir) => path.startsWith(`${dir}/`)))
  );
}

/** adds an eyes reaction to the comments or the labeled issue that started a run */
export async function acknowledge(event: GitHubEvent, options: GitHubOptions): Promise<void> {
  const { octokit } = connect(options);
  const react = (subject: string) =>
    octokit.request(`POST /repos/${options.repository}/${subject}/reactions`, { content: 'eyes' });
  const { issue, comment, review } = event;
  if (review || comment?.path)
    for (const { id } of linesOf(event)) await react(`pulls/comments/${id}`);
  else if (comment) await react(`issues/comments/${comment.id}`);
  else if (issue) await react(`issues/${issue.number}`);
}

/** the comment that a thread on the diff starts with, GitHub only takes replies to it */
export const rootOf = (comment?: Comment) =>
  comment?.path ? (comment.in_reply_to_id ?? comment.id) : undefined;

/** Answers an authorized request even when the run couldn't prepare a task. */
export async function replyToRequest(
  event: GitHubEvent,
  body: string,
  options: GitHubOptions,
): Promise<void> {
  const { issue = event.pull_request, comment } = event;
  if (issue)
    await postReply(
      connect(options),
      { number: issue.number, reviewComment: rootOf(comment) },
      body,
    );
}
