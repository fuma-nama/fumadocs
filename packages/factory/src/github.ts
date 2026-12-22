import fs from 'node:fs/promises';
import { openGit, repositoryOf } from './git';
import { connect, isOwn, tip } from './github/client';
import { eventSchema } from './github/event';
import { publish } from './github/publish';
import { taskFromEvent, taskFromIssue } from './github/task';
import type { Platform } from './platform';

export {
  acknowledge,
  authorizeRequest,
  eventSchema,
  type GitHubEvent,
  isAbout,
  replyToRequest,
} from './github/event';
export { taskFromEvent } from './github/task';
export { mentions } from './markdown';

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
        // a number, `#12` or the URL. Others are of another platform, and need no token of GitHub.
        if (!/^(?:#?\d+|https:\/\/(?:[^/]+\/){3}(?:issues|pull)\/\d+)$/.test(issue)) return;
        return taskFromIssue(issue, await readOptions());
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
