import { isUtf8 } from 'node:buffer';
import { RequestError } from '@octokit/request-error';
import { defuse, defuseText } from '../markdown';
import { formatResult, type Published } from '../platform';
import { isBranchOf, type PreparedTask, type Result, type Task } from '../task';
import { commitOf, type Connection, isOwn, postReply, threadOf } from './client';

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
