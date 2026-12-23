import { isUtf8 } from 'node:buffer';
import { RequestError } from '@octokit/request-error';
import { defuse, defuseText } from '../markdown';
import { formatResult, type Published } from '../platform';
import { isBranchOf, type PreparedTask, type Result, type Task } from '../task';
import {
  commitOf,
  type Connection,
  isOwn,
  isStatus,
  postReply,
  type Thread,
  threadOf,
} from './client';

/**
 * Commits the edits of a run to its pull request, or opens one. No commit is ever overwritten, and a branch that someone else pushed to stays as it is.
 *
 * GitHub can do what a request asks for and lose the answer. So Octokit and callers may try again, each step finds what an earlier try did. Only a comment can appear twice.
 */
export async function publish(
  task: PreparedTask,
  result: Result,
  connection: Connection,
): Promise<Published | undefined> {
  const { octokit, repo } = connection;
  const { data } = await octokit.request('GET /repos/{owner}/{repo}', repo);
  // another platform answers in its own threads
  const thread = task.thread ? threadOf(task.thread, data.html_url) : undefined;
  const report = formatResult(result);
  // the docs sites of a repository answer in the same thread. Like the branch, the title and the answer name the site only when there are several.
  const site = task.site && isBranchOf(task.branch, task.site) ? task.site : '';
  const where = site ? ` in \`${site}\`` : '';
  // what its pull request says is about the whole site, not about the edits of one run
  const isSetup = task.kind === 'init' || task.kind === 'create';
  if (task.fork || (result.files.length === 0 && !(isSetup && task.pull && !thread))) {
    const answer = task.fork
      ? `This PR comes from a fork. I can't push to it. Apply these suggestions${where} on the contributor's branch, or ask again after merge.\n\n${report}`
      : `No docs changed${where}. ${report}`;
    return thread && postReply(connection, thread, answer);
  }

  const base = { ref: task.target ?? data.default_branch, sha: task.base };
  // the reason is of the task, which the agent can't change
  const reason = reasonOf(task, thread, connection.repository, data.html_url);
  const title = defuseText(
    `docs${site ? `(${site})` : ''}: ${result.title}`.replace(/\s+/g, ' ').slice(0, 200),
  );
  const commit: Commit = {
    message: { headline: title, body: `${defuseText(result.summary)}\n\n${reason}` },
    files: result.files,
  };
  const next = isSetup
    ? 'You can push to this branch, or merge it to start maintaining your docs.'
    : 'You can push to this branch, or comment with `@fumadocs` and what to change.';
  const body = `${reason}\n\n${defuse(report)}\n\n${next}`;
  if (!task.pull)
    return { url: await openPull(connection, task, { title, body, base: base.ref }, commit) };

  if (result.files.length > 0) await commitPull(connection, task.pull, base, commit);
  if (thread)
    await postReply(connection, thread, `Updated the docs${where}: ${result.title}\n\n${report}`);
  const params = { ...repo, pull_number: task.pull.number };
  const { data: pull } = await octokit.request(
    'GET /repos/{owner}/{repo}/pulls/{pull_number}',
    params,
  );
  if (!thread && isSetup)
    await octokit.request('PATCH /repos/{owner}/{repo}/pulls/{pull_number}', {
      ...params,
      title,
      body,
    });
  else if (!thread) {
    const update = defuse(`## ${result.title}\n\n${reason}\n\n${report}`);
    const body = `${pull.body ?? ''}\n\n${update}`;
    // GitHub takes no more
    if (!pull.body?.includes(update) && body.length <= 65_536)
      await octokit.request('PATCH /repos/{owner}/{repo}/pulls/{pull_number}', { ...params, body });
  }
  return { url: pull.html_url };
}

/** what started the run, with links */
function reasonOf(
  task: PreparedTask,
  thread: Thread | undefined,
  repository: string,
  home: string,
): string {
  if (task.thread) return `Refs ${thread ? `#${thread.number}` : task.thread}`;
  let links = '';
  for (const { repository: name, range } of [
    { repository, range: task.range },
    ...(task.code ?? []),
  ])
    // the code can be on another host
    if (range && range.from !== range.to && name.includes('/'))
      links += ` ${new URL(`/${name}/compare/${range.from}...${range.to}`, home)}`;
  return links ? `Changes:${links}` : `Task: ${task.title}`;
}

type Pull = NonNullable<Task['pull']>;

interface Commit {
  message: { headline: string; body: string };
  files: Result['files'];
}

/** the message like Git has it, tells the commit of an earlier try from those of people */
const textOf = ({ message }: Commit) => `${message.headline}\n\n${message.body}`;

/** @returns the URL of the pull request */
async function openPull(
  connection: Connection,
  { branch, base: sha, draft }: PreparedTask,
  pull: { title: string; body: string; base: string },
  commit: Commit,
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
    await commitFiles(connection, branch, sha, commit);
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

const stale = (branch: string, cause?: unknown) =>
  new Error(`someone pushed to \`${branch}\` during the run, start a new one`, { cause });

/** Adds a commit to an open pull request. What people pushed during the run stays, as long as it's in other files. */
async function commitPull(
  connection: Connection,
  pull: Pull,
  base: { ref: string; sha: string },
  commit: Commit,
): Promise<void> {
  const { octokit, repo, repository } = connection;
  const { number, branch, head, own, conflicts } = pull;
  const { data: current } = await octokit.request('GET /repos/{owner}/{repo}/pulls/{pull_number}', {
    ...repo,
    pull_number: number,
  });
  if (
    current.state !== 'open' ||
    current.head.ref !== branch ||
    branch === base.ref ||
    branch === current.base.repo.default_branch ||
    !isOwn(current.head, repository)
  )
    throw new Error(`#${number} was closed or changed during the run, start a new one`);
  if (own && current.base.ref !== base.ref)
    throw new Error(
      `#${number} targets \`${current.base.ref}\` instead of \`${base.ref}\`, close it or change its base, and run it again`,
    );

  const tip = await commitOf(connection, `heads/${branch}`);
  // an earlier try made it and lost the answer
  if (tip.sha !== head && tip.commit.message === textOf(commit)) return;
  // without the merge of the base by an earlier try
  const pushed = (tip.sha !== head && mergedInto(tip, branch, base.sha)) || tip.sha;
  if (pushed !== head && (await overlaps(connection, `${head}...${pushed}`, commit.files)))
    throw stale(branch);

  if (conflicts?.length) {
    const merge = await createMergeCommit(connection, [head, base.sha], commit);
    if (pushed === head) await fastForward(connection, pull, merge);
    // GitHub merges it with what people pushed. It takes no expected head, so an edit of the same file that arrives only now stays too, unless it conflicts.
    else
      await mergeInto(connection, branch, merge, textOf(commit)).catch((error: unknown) => {
        throw isStatus(error, 409) ? stale(branch, error) : error;
      });
    return;
  }
  // like the run did, unless an earlier try merged it
  const merges = own && tip.sha === pushed;
  const parent = merges ? await mergeBase(connection, pull, tip.sha, base.sha) : tip.sha;
  await commitFiles(connection, branch, parent, commit);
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

/** Does nothing when the branch has the commit already. */
const mergeInto = ({ octokit, repo }: Connection, branch: string, sha: string, message: string) =>
  octokit.request('POST /repos/{owner}/{repo}/merges', {
    ...repo,
    base: branch,
    head: sha,
    commit_message: message,
  });

const mergeMessage = (branch: string, base: string) => `Merge ${base} into ${branch}`;

/** the commit that {@link mergeBase} merged the base into, if `commit` is its merge */
const mergedInto = (
  { parents, commit }: Awaited<ReturnType<typeof commitOf>>,
  branch: string,
  base: string,
) =>
  parents[1]?.sha === base && commit.message === mergeMessage(branch, base)
    ? parents[0].sha
    : undefined;

/** @returns the commit of the branch, on top of `tip` */
async function mergeBase(
  connection: Connection,
  { branch, head }: Pull,
  tip: string,
  base: string,
): Promise<string> {
  try {
    await mergeInto(connection, branch, base, mergeMessage(branch, base));
  } catch (error) {
    if (isStatus(error, 409) && tip !== head) throw stale(branch, error);
    // without the permission to change workflows, GitHub refuses a base that changed them
    if (!isStatus(error, 403) || !/workflow/i.test(error.message)) throw error;
  }
  const merged = await commitOf(connection, `heads/${branch}`);
  if (merged.sha !== tip && mergedInto(merged, branch, base) !== tip) throw stale(branch);
  return merged.sha;
}

async function fastForward(
  connection: Connection,
  { branch, head }: Pull,
  sha: string,
): Promise<void> {
  const { octokit, repo } = connection;
  await octokit
    .request('PATCH /repos/{owner}/{repo}/git/refs/{ref}', {
      ...repo,
      ref: `heads/${branch}`,
      sha,
      force: false,
    })
    .catch(async (cause: unknown) => {
      const tip = await commitOf(connection, `heads/${branch}`);
      if (tip.sha === sha) return;
      throw tip.sha === head ? cause : stale(branch, cause);
    });
}

/**
 * Merges the base with its conflicts resolved: the files are all that the pull request changes in it.
 *
 * @returns the commit, which is on no branch yet
 */
async function createMergeCommit(
  connection: Connection,
  parents: [head: string, base: string],
  commit: Commit,
): Promise<string> {
  const { octokit, repo } = connection;
  const tree: ({ path: string; mode: '100644' | '100755'; type: 'blob' } & (
    | { sha: string | null }
    | { content: string }
  ))[] = [];
  for (const { path, content, executable } of commit.files) {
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
    message: textOf(commit),
    tree: created.sha,
    parents,
  });
  return merge.sha;
}

/** commits to a branch, only when its last commit is `expectedHeadOid` */
async function commitFiles(
  connection: Connection,
  branch: string,
  expectedHeadOid: string,
  commit: Commit,
): Promise<void> {
  const additions: { path: string; contents: string }[] = [];
  const deletions: { path: string }[] = [];
  for (const { path, content } of commit.files)
    if (content === null) deletions.push({ path });
    else additions.push({ path, contents: content });

  await connection.octokit
    .graphql(
      'mutation ($input: CreateCommitOnBranchInput!) { createCommitOnBranch(input: $input) { commit { oid } } }',
      {
        input: {
          branch: { repositoryNameWithOwner: connection.repository, branchName: branch },
          expectedHeadOid,
          message: commit.message,
          fileChanges: { additions, deletions },
        },
      },
    )
    .catch(async (cause: unknown) => {
      const tip = await commitOf(connection, `heads/${branch}`);
      if (tip.sha === expectedHeadOid) throw cause;
      // of an earlier try: runs on a branch take turns, and the commits of people have other messages
      if (tip.parents[0]?.sha === expectedHeadOid && tip.commit.message === textOf(commit)) return;
      throw stale(branch, cause);
    });
}
