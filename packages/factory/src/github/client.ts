import { Octokit } from '@octokit/core';
import { paginateRest } from '@octokit/plugin-paginate-rest';
import { retry } from '@octokit/plugin-retry';
import { throttling } from '@octokit/plugin-throttling';
import { RequestError } from '@octokit/request-error';
import type { GitHubOptions } from '../github';
import { defuse } from '../markdown';
import type { Published } from '../platform';

const Client = Octokit.plugin(paginateRest, retry, throttling);

/** Only for modules that `github.ts` doesn't export from, or the published types would import Octokit, which is bundled. */
export type Connection = ReturnType<typeof connect>;

export function connect({ token, repository, url }: GitHubOptions) {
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
export function threadOf(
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
export const isOwn = ({ repo }: { repo: { full_name: string } | null }, repository: string) =>
  repo?.full_name === repository;

/** The commit of a branch. `GET /pulls` can lag behind for the head, and keeps an old one for the base. */
export async function tip(connection: Connection, { ref, sha }: { ref: string; sha: string }) {
  try {
    return (await commitOf(connection, `heads/${ref}`)).sha;
  } catch (error) {
    // the branch was deleted
    if (error instanceof RequestError && [404, 422].includes(error.status)) return sha;
    throw error;
  }
}

/** @param ref - a commit, or `heads/<branch>` */
export async function commitOf({ octokit, repo }: Connection, ref: string) {
  const { data } = await octokit.request('GET /repos/{owner}/{repo}/commits/{ref}', {
    ...repo,
    ref,
  });
  return data;
}

export async function postReply(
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
