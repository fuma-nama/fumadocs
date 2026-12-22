import { z } from 'zod';
import type { GitHubOptions } from '../github';
import { mentions } from '../markdown';
import { connect, postReply } from './client';

const user = z.object({ login: z.string(), type: z.string().optional() });
export const location = z.object({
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

export const rootOf = (comment: GitHubEvent['comment']) =>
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
