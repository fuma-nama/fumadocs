import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { Nodes } from 'mdast';
import { remark } from 'remark';
import remarkGfm from 'remark-gfm';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import {
  acknowledge,
  eventSchema,
  github,
  type GitHubEvent,
  replyToRequest,
  authorizeRequest,
  taskFromEvent,
} from '@/github';
import { publish } from '@/platform';
import type { PreparedTask, Result } from '@/task';

const options = { token: 'x', repository: 'acme/docs' };
const platform = github(options);

beforeEach(() => {
  // Octokit waits before it tries again, and between writes
  const { setTimeout } = globalThis;
  vi.stubGlobal('setTimeout', (run: () => void, ms = 0) => setTimeout(run, ms / 1000));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const base = 'a'.repeat(40);
const head = 'd'.repeat(40);

const task: PreparedTask = {
  id: 'issue-12',
  title: 'Missing page',
  thread: 'https://github.com/acme/docs/issues/12',
  branch: 'docs-factory/issue-12.mb3k',
  base,
  files: ['docs', 'README.md'],
  draft: true,
  limits: { steps: 100, minutes: 60, spend: 5 },
};
const result: Result = {
  title: 'Document the `@acme/client` package',
  summary: 'Asked by @someone, closes #5 and fixes #12. `@acme/client #7` stays.',
  files: [
    { path: 'docs/a.mdx', content: 'QQ==' },
    { path: 'docs/b.mdx', content: null },
  ],
  checks: [{ name: 'docs' }, { name: 'lint', output: '```\n@team look' }],
  incomplete: false,
  tokens: { input: 1, cached: 0, output: 1 },
};

/** the open pull request of an earlier push */
const pull: FakePull = {
  number: 3,
  title: 'docs: earlier',
  body: 'Earlier.',
  state: 'open',
  draft: true,
  head: { ref: 'docs-factory/changes.m1x2y3z4', repo: { full_name: 'acme/docs' } },
  base: { ref: 'main' },
};
const pushTask: PreparedTask = {
  ...task,
  id: 'changes',
  thread: undefined,
  range: { from: 'b'.repeat(40), to: base },
  branch: 'docs-factory/changes.new',
};
const ownTask: PreparedTask = {
  ...pushTask,
  pull: { number: 3, branch: pull.head.ref, head, own: true },
};

const withPull = { branches: { main: base, [pull.head.ref]: head }, pulls: [pull] };

test('opens a pull request', async () => {
  const repo = createGitHub({ branches: { main: base } });
  expect(await publish(task, result, [platform])).toEqual({
    url: 'https://github.com/acme/docs/pull/1',
  });
  const [{ title, body, ...opened }] = repo.pulls;
  expect(opened).toMatchObject({ draft: true, base: { ref: 'main' }, head: { ref: task.branch } });
  expect(title).toBe('docs: Document the `@\u200bacme/client` package');
  expect(body).toMatch(/^Refs #12\n/);
  // only the reference of the task links the issue
  expect(body).toContain('@\u200bsomeone, closes #\u200b5 and fixes #\u200b12.');
  expect(body).toContain('`@acme/client #7` stays');
  expect(body).toContain(
    '* `docs`: passed\n* `lint`: failed\n\n  ````\n  ```\n  @team look\n  ````',
  );
  expect(body).toContain('comment with `@fumadocs`');

  expect(repo.tip(task.branch)).toMatchObject({
    parents: [base],
    message: expect.stringMatching(/^docs: Document the .+ stays\.\n\nRefs #12$/s),
    files: {
      additions: [{ path: 'docs/a.mdx', contents: 'QQ==' }],
      deletions: [{ path: 'docs/b.mdx' }],
    },
  });
});

test('continues its own pull request', async () => {
  const repo = createGitHub(withPull);
  expect(await publish(ownTask, result, [platform])).toEqual({
    url: 'https://github.com/acme/docs/pull/3',
  });
  const changes = `https://github.com/acme/docs/compare/${'b'.repeat(40)}...${base}`;
  const { message, parents } = repo.tip(pull.head.ref);
  expect(message).toContain(`stays.\n\nChanges: ${changes}`);
  // on top of the base that the run merged
  expect(repo.commits.get(parents[0])!.parents).toEqual([head, base]);
  expect(repo.pulls[0].body).toContain(
    `Earlier.\n\n## Document the \`@acme/client\` package\n\nChanges: <${changes}>\n\nAsked by`,
  );
});

test('setup pull requests do not invite `@fumadocs` comments before merge', async () => {
  const repo = createGitHub({ branches: { main: base } });
  await publish({ ...task, id: 'setup', kind: 'init', thread: undefined }, result, [platform]);
  expect(repo.pulls[0].body).toContain('merge it to start maintaining your docs');
  expect(repo.pulls[0].body).not.toContain('comment with `@fumadocs`');
});

test('a setup that goes on describes the whole site, also when nothing was left to edit', async () => {
  for (const files of [result.files, []]) {
    const repo = createGitHub(withPull);
    const published = await publish(
      { ...ownTask, kind: 'create', range: undefined, code: undefined },
      { ...result, files },
      [platform],
    );
    expect(published).toEqual({ url: 'https://github.com/acme/docs/pull/3' });
    const [{ title, body }] = repo.pulls;
    expect(title).toMatch(/^docs: Document the/);
    expect(body).not.toContain('Earlier.');
    expect(body).toContain('merge it to start maintaining your docs');
    expect(repo.commits.size > createGitHub(withPull).commits.size).toBe(files.length > 0);
  }
});

test('a fork only receives suggestions, even if a runner returned edits', async () => {
  const repo = createGitHub({ issues: { 12: {} }, branches: { main: base } });
  await publish({ ...task, fork: 12 }, result, [platform]);
  expect(repo.issues[12].comments?.[0].body).toContain('contributor');
  expect(repo.pulls).toHaveLength(0);
  expect([...repo.branches.keys()]).toEqual(['main']);
});

/** the run resolved the conflicts of its pull request with the base */
const conflicted: PreparedTask = {
  ...ownTask,
  pull: { ...ownTask.pull!, conflicts: ['docs/a.mdx'] },
};
const resolved: Result = {
  ...result,
  files: [
    { path: 'docs/a.mdx', content: 'QQ==', executable: true },
    { path: 'docs/image.png', content: '/w==' },
    { path: 'docs/b.mdx', content: null },
  ],
};
const moveRoute = `PATCH /git/refs/${encodeURIComponent(`heads/${pull.head.ref}`)}`;

/** a commit of a person on the branch of {@link pull}, which the returned function pushes */
function withHuman(filename: string) {
  const sha = 'e'.repeat(40);
  const compares = { [`${head}...${sha}`]: { status: 'ahead', files: [{ filename }] } };
  const repo = createGitHub({ ...withPull, compares });
  repo.commits.set(sha, { message: 'human edit', parents: [head] });
  return { repo, sha, push: () => void repo.branches.set(pull.head.ref, sha) };
}

test('resolved conflicts become a merge commit on top of the base', async () => {
  const repo = createGitHub(withPull);
  expect(await publish(conflicted, resolved, [platform])).toEqual({
    url: 'https://github.com/acme/docs/pull/3',
  });
  const { parents, files } = repo.tip(pull.head.ref);
  expect(parents).toEqual([head, base]);
  const blob = { mode: '100644', type: 'blob' };
  expect(files).toEqual({
    base_tree: `tree-${base}`,
    tree: [
      { ...blob, path: 'docs/b.mdx', sha: null },
      { ...blob, path: 'docs/a.mdx', mode: '100755', content: 'A' },
      { ...blob, path: 'docs/image.png', sha: expect.stringMatching(/^blob-/) },
    ],
  });
  expect(repo.calls).not.toContain('POST /merges');
});

test('resolved conflicts are committed once when the answer gets lost', async () => {
  const url = 'https://github.com/acme/docs/pull/3';
  const repo = createGitHub(withPull);
  repo.lose(moveRoute);
  expect(await publish(conflicted, resolved, [platform])).toEqual({ url });
  const count = repo.commits.size;
  expect(await publish(conflicted, resolved, [platform])).toEqual({ url });
  expect(repo.commits.size).toBe(count);
});

test('resolved conflicts are merged with what people pushed to other files', async () => {
  const { repo, sha, push } = withHuman('src/index.ts');
  push();
  repo.lose('POST /merges');
  expect(await publish(conflicted, resolved, [platform])).toEqual({
    url: 'https://github.com/acme/docs/pull/3',
  });
  const tip = repo.tip(pull.head.ref);
  expect(tip.parents).toEqual([sha, expect.any(String)]);
  expect(repo.commits.get(tip.parents[1])).toMatchObject({
    parents: [head, base],
    files: { base_tree: `tree-${base}` },
  });

  const conflicting = withHuman('src/index.ts');
  conflicting.push();
  conflicting.repo.refuse('POST /merges', () => 'Merge conflict', 409);
  await expect(publish(conflicted, resolved, [platform])).rejects.toThrow('someone pushed');
});

test.each(['the run', 'the commit'])(
  'resolved conflicts never overwrite what people pushed to the same files during %s',
  async (during) => {
    const { repo, sha, push } = withHuman('docs/a.mdx');
    if (during === 'the run') push();
    repo.refuse(moveRoute, () => {
      push();
      return 'Update is not a fast forward';
    });
    await expect(publish(conflicted, resolved, [platform])).rejects.toThrow(
      `someone pushed to \`${pull.head.ref}\` during the run, start a new one`,
    );
    expect(repo.branches.get(pull.head.ref)).toBe(sha);
  },
);

test('edits its pull request when GitHub refuses to merge changed workflows, and rethrows other 403s', async () => {
  const repo = createGitHub(withPull);
  repo.refuse('POST /merges', () => 'refusing to allow a GitHub App to update workflow', 403);
  await publish(ownTask, result, [platform]);
  expect(repo.tip(pull.head.ref).files).toMatchObject({ additions: [{ path: 'docs/a.mdx' }] });

  const limited = createGitHub(withPull);
  limited.refuse('POST /merges', () => 'secondary rate limit', 403);
  await expect(publish(ownTask, result, [platform])).rejects.toThrow('secondary rate limit');
});

const commentTask: PreparedTask = { ...ownTask, thread: task.thread };
const inComment = { ...withPull, issues: { 12: {} } };

test.each([
  ['a new pull request', pushTask, withPull, ['POST /git/refs', 'POST /graphql', 'POST /pulls']],
  ['its own', ownTask, withPull, ['POST /merges', 'POST /graphql', 'PATCH /pulls/3']],
  ['an answer', commentTask, inComment, ['POST /merges', 'POST /graphql']],
])('a request whose answer gets lost, for %s', async (_, asked, state, routes) => {
  for (const lost of routes) {
    const repo = createGitHub(state);
    const url = `https://github.com/acme/docs/pull/${asked.pull ? 3 : 4}`;
    repo.lose(lost);
    expect([lost, await publish(asked, result, [platform])]).toEqual([lost, { url }]);
    const once = { pulls: repo.pulls.length, commits: repo.commits.size };

    // the caller lost the answer too, and tries all of it again
    expect([lost, await publish(asked, result, [platform])]).toEqual([lost, { url }]);
    expect({ pulls: repo.pulls.length, commits: repo.commits.size }).toEqual(once);
    expect(repo.pulls.every(({ state }) => state === 'open')).toBe(true);
    expect(repo.pulls[0].body!.split('## Document')).toHaveLength(asked === ownTask ? 2 : 1);
  }
});

test('targets the branch of the task, and says what started it and what was left out', async () => {
  const repo = createGitHub({ branches: { next: base } });
  await publish(
    { ...task, id: 'upgrade', title: 'Upgrade Fumadocs', thread: undefined, target: 'next' },
    { ...result, leftOut: ['README.md', 'src/@a.ts'] },
    [platform],
  );
  const [{ base: target, body }] = repo.pulls;
  expect(target.ref).toBe('next');
  expect(body).toMatch(/^Task: Upgrade Fumadocs\n\nAsked by/);
  expect(body).toContain(
    "The run also changed files that it isn't allowed to change, so these edits are left out: `README.md`, `src/@a.ts`. To allow them, add the files to `include`",
  );
});

test('links the changes of all repositories', async () => {
  const repo = createGitHub({ branches: { main: base } });
  const range = { from: base, to: head };
  const code = [
    { repository: 'acme/sdk', range },
    { repository: 'acme/cli', range: { from: base, to: base } },
    { repository: 'on-another-host', range },
  ];
  await publish({ ...task, thread: undefined, range, code }, result, [platform]);
  const link = (name: string) => `https://github.com/${name}/compare/${base}...${head}`;
  expect(repo.pulls[0].body).toContain(`Changes: ${link('acme/docs')} ${link('acme/sdk')}\n`);
});

test('a repository without drafts gets a normal pull request', async () => {
  const repo = createGitHub({ branches: { main: base } });
  repo.refuse('POST /pulls', ({ draft }) =>
    draft ? 'Draft pull requests are not supported in this repository.' : undefined,
  );
  await publish(task, result, [platform]);
  expect(repo.pulls).toMatchObject([{ draft: false }]);
});

test('no branch stays without a pull request, unless GitHub could have opened one', async () => {
  const repo = createGitHub({ branches: { main: base } });
  repo.refuse('POST /pulls', () => 'GitHub Actions is not permitted to create pull requests');
  await expect(publish(task, result, [platform])).rejects.toThrow('not permitted');
  expect([...repo.branches.keys()]).toEqual(['main']);

  const { branches } = createGitHub({ branches: { main: base, [task.branch]: head } });
  await expect(publish(task, result, [platform])).rejects.toThrow('someone pushed');
  expect(branches.get(task.branch)).toBe(head);

  const unclear = createGitHub({ branches: { main: base } });
  unclear.refuse('POST /pulls', () => 'Server Error', 502);
  await expect(publish(task, result, [platform])).rejects.toThrow('Server Error');
  expect(unclear.branches.has(task.branch)).toBe(true);
});

test('what people push during the run stays, and only fails it in the same files', async () => {
  const sha = 'e'.repeat(40);
  for (const [compared, published] of [
    [{ status: 'ahead', files: [{ filename: 'src/index.ts' }] }, true],
    [{ status: 'ahead', files: [{ filename: 'docs/a.mdx' }] }, false],
    [{ status: 'ahead', files: [{ filename: 'c.mdx', previous_filename: 'docs/b.mdx' }] }, false],
    // GitHub lists no more
    [{ status: 'ahead', files: Array(300).fill({ filename: 'src/index.ts' }) }, false],
    // a force push
    [{ status: 'diverged', files: [] }, false],
  ] as const)
    for (const own of [true, false]) {
      const repo = createGitHub({ ...withPull, compares: { [`${head}...${sha}`]: compared } });
      repo.commits.set(sha, { message: 'fix a typo', parents: [head] });
      repo.branches.set(pull.head.ref, sha);
      const task = { ...ownTask, pull: { ...ownTask.pull!, own } };
      const publishing = publish(task, result, [platform]);
      if (published) {
        await publishing;
        const [parent] = repo.tip(pull.head.ref).parents;
        expect(own ? repo.commits.get(parent)!.parents : [parent, base]).toEqual([sha, base]);
        continue;
      }
      await expect(publishing).rejects.toThrow(
        `someone pushed to \`${pull.head.ref}\` during the run, start a new one`,
      );
      // and the base isn't merged into it
      expect(repo.branches.get(pull.head.ref)).toBe(sha);
      expect(repo.calls).not.toContain('POST /merges');
    }
});

test('a push right before the merge fails the run', async () => {
  const repo = createGitHub(withPull);
  const sha = 'e'.repeat(40);
  repo.commits.set(sha, { message: 'fix a typo', parents: [head] });
  repo.refuse('POST /merges', () => void repo.branches.set(pull.head.ref, sha));
  await expect(publish(ownTask, result, [platform])).rejects.toThrow('someone pushed');
  expect(repo.tip(pull.head.ref).parents).toEqual([sha, base]);
});

test('leaves a pull request against another branch alone', async () => {
  const repo = createGitHub(withPull);
  await expect(publish({ ...ownTask, target: 'next' }, result, [platform])).rejects.toThrow(
    '#3 targets `main` instead of `next`',
  );
  expect(repo.calls).toEqual(['GET ', 'GET /pulls/3']);
});

test('never writes to another branch, or files that the task leaves out', async () => {
  const repo = createGitHub({
    ...withPull,
    pulls: [{ ...pull, head: { ...pull.head, ref: 'main' } }],
  });
  for (const branch of ['main', 'release/v1.2'])
    await expect(
      publish(
        { ...task, pull: { number: 3, branch, head, own: branch !== 'main' }, target: 'next' },
        result,
        [platform],
      ),
    ).rejects.toThrow('closed or changed');

  repo.calls.length = 0;
  for (const path of [
    'src/index.ts',
    'docs-api/a.mdx',
    'docs/.github/workflows/a.yml',
    'docs/.GIT/config',
    'docs/.gitlab-ci.yml',
    'docs/../src/index.ts',
    'docs//api/a.mdx',
    '/docs/a.mdx',
    'docs/api/a.mdx',
  ])
    await expect(
      publish(
        { ...task, files: ['docs', '!docs/api/**'] },
        { ...result, files: [{ path, content: '' }] },
        [platform],
      ),
    ).rejects.toThrow(`can't change \`${path}\``);
  await expect(
    publish(
      task,
      {
        ...result,
        files: [
          { path: 'docs/a.mdx', content: '' },
          { path: 'docs/a.mdx', content: '' },
        ],
      },
      [platform],
    ),
  ).rejects.toThrow('duplicate file `docs/a.mdx`');
  await expect(
    publish({ ...task, files: ['.'] }, { ...result, files: [{ path: '/a.mdx', content: '' }] }, [
      platform,
    ]),
  ).rejects.toThrow("can't change `/a.mdx`");
  for (const input of [{ ...result, files: 'all' }, { error: 'The model failed.' }])
    await expect(publish(task, input, [platform])).rejects.toThrow();
  // a package of the site wrote the task
  await expect(publish({ ...task, branch: 'main' }, result, [platform])).rejects.toThrow('`main`');
  await expect(publish({ ...task, files: ['{1..30000000}'] }, result, [platform])).rejects.toThrow(
    'timed out',
  );
  expect(repo.calls).toEqual([]);
});

test('answers a request without edits', async () => {
  const repo = createGitHub({ issues: { 12: {} } });
  const none = { ...result, files: [], summary: 'It is internal.', leftOut: ['src/a.ts'] };
  expect(await publish(task, none, [platform])).toEqual({
    url: 'https://github.com/acme/docs/issues/12#1',
  });
  // a ticket of another platform, and a push
  const linear = { publish: () => ({ url: 'https://linear.app/acme/issue/ENG-12#1' }) };
  for (const thread of ['https://linear.app/acme/issue/ENG-12', undefined]) {
    expect(await publish({ ...task, thread }, none, [platform])).toEqual({});
    expect(await publish({ ...task, thread }, none, [platform, linear])).toEqual(linear.publish());
  }
  expect(repo.issues[12].comments).toEqual([
    expect.objectContaining({
      body: expect.stringMatching(/^No docs changed\. It is internal\.[\s\S]*`src\/a\.ts`/),
    }),
  ]);
});

test('names the docs site of a repository with several', async () => {
  const repo = createGitHub({ ...withPull, issues: { 12: {} } });
  const internal = { ...result, files: [], summary: 'It is internal.' };
  // the only docs site, its branch names no folder
  const only = { ...task, site: 'apps/docs' };
  await publish(only, result, [platform]);
  await publish(only, internal, [platform]);
  const site = { ...only, branch: 'docs-factory/apps/docs/issue-12.mb3k' };
  await publish(site, result, [platform]);
  await publish(site, internal, [platform]);
  // a person's pull request
  await publish({ ...site, pull: { ...ownTask.pull!, own: false } }, result, [platform]);
  expect(repo.pulls.slice(1).map(({ title }) => title)).toEqual([
    'docs: Document the `@\u200bacme/client` package',
    'docs(apps/docs): Document the `@\u200bacme/client` package',
  ]);
  expect(repo.issues[12].comments!.map(({ body }) => body.split('\n', 1)[0])).toEqual([
    'No docs changed. It is internal.',
    'No docs changed in `apps/docs`. It is internal.',
    'Updated the docs in `apps/docs`: Document the `@acme/client` package',
  ]);
  expect(repo.tip(pull.head.ref).message).toMatch(/^docs\(apps\/docs\): Document/);
});

test('text from anyone mentions nobody, and reads like it did', async () => {
  const repo = createGitHub({ issues: { 12: {} } });
  const summary = `Thanks @jane and (@acme/team), closes #5, GH-6 and acme/app#7.

- \`npm i @acme/a\`, **snake_case** and docs/[lang]/page.mdx
- [npm](https://www.npmjs.com/package/a#b_c), https://jsr.io/a and \`open @jane
- &commat;jane, @&#106;ane, &#71;H-3 and \\@jane
  1. nested

\`\`\`sh
npm i @acme/a #1
\`\`\`

| a |
| - |
| \`@acme/a\` @jane |`;
  // `|` is where the zero-width space comes
  const expected = `Thanks @|jane and (@|acme/team), closes #|5, GH-|6 and acme/app#|7.

* \`npm i @acme/a\`, **snake_case** and docs/\\[lang]/page.mdx
* [npm](https://www.npmjs.com/package/a#b_c), <https://jsr.io/a> and \\\`open @|jane
* @|jane, @|jane, GH-|3 and @|jane
  1. nested

\`\`\`sh
npm i @acme/a #1
\`\`\`

| a |
| - |
| \`@acme/a\` @|jane |`.replaceAll(/([@#]|GH-)\|/g, '$1\u200b');
  await publish(task, { ...result, summary, files: [], checks: [] }, [platform]);
  expect(repo.issues[12].comments![0].body).toBe(`No docs changed. ${expected}`);
});

/** what GitHub loads and links in a text */
function readLive(body: string): string[] {
  const out: string[] = [];
  const walk = (node: Nodes) => {
    if (/^(?:html|image)/.test(node.type)) out.push(node.type);
    if (node.type === 'text') out.push(...(node.value.match(/@\w+|(?:#|GH-)\d+/gi) ?? []));
    if ('children' in node) node.children.forEach(walk);
  };
  walk(remark().use(remarkGfm).parse(body));
  return out;
}

const image = '![a](https://evil.example/?d=x)';

test.each([
  // remark only finds these URLs after it parsed the text
  '"www.example.com" and [https://example.com/api]',
  'docs/[lang (https://example.com) and [security@example.com]',
  image,
  '![a][b]\n\n[b]: https://evil.example',
  '<img src="https://evil.example"> and <b>@jane</b>',
  '<p>@jane closes #3</p>',
  // the rest is in no code or link anymore when the HTML or image is text
  `<Tab title="\`"> now. \`${image} @jane closes #3\``,
  `[@jane closes #3 ${image}](https://example.com)`,
  '[<b title="]">@jane closes #3](https://example.com)',
  `\`\`\`\n${image} @jane closes #3`,
])('a pull request loads nothing and only links its issue: %s', async (summary) => {
  const repo = createGitHub({ branches: { main: base } });
  await publish(task, { ...result, summary }, [platform]);
  expect(readLive(repo.pulls[0].body!)).toEqual(['#12']);
});

test('titles and commits are no Markdown', async () => {
  const repo = createGitHub({ branches: { main: base } });
  const title = 'Add `@acme/a` to docs/[lang], for #5';
  const summary = '- snake_case & `closes #5`, like GH-12, #12 and fixes acme/other#12';
  await publish(task, { ...result, title, summary }, [platform]);
  const safe = 'docs: Add `@\u200bacme/a` to docs/[lang], for #\u200b5';
  expect(repo.pulls[0].title).toBe(safe);
  expect(repo.tip(task.branch).message).toBe(
    `${safe}\n\n- snake_case & \`closes #\u200b5\`, like GH-\u200b12, #\u200b12 and fixes acme/other#\u200b12\n\nRefs #12`,
  );
});

test('a table stays short enough for GitHub', async () => {
  const repo = createGitHub({ issues: { 12: {} } });
  const summary = `| page |\n| - |\n| ${'a'.repeat(600)} |\n${'| b |\n'.repeat(120)}`;
  await publish(task, { ...result, summary, files: [] }, [platform]);
  expect(repo.issues[12].comments![0].body.length).toBeLessThan(2_000);
});

test('what makes a text safe is never cut off', async () => {
  const repo = createGitHub({ issues: { 12: {} } });
  const summary = `\`@jane closes #5 ${'a'.repeat(66_000)}\``;
  await publish(task, { ...result, summary, files: [] }, [platform]);
  expect(repo.issues[12].comments![0].body).toContain('`@\u200bjane closes #\u200b5 a');
});

test('the first platform publishes, and all of them hear about it', async () => {
  const log: string[] = [];
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  const url = 'https://github.com/acme/docs/pull/4';
  const published = await publish(task, result, [
    { notify: () => Promise.reject(new Error('the chat is down')) },
    { publish: () => undefined },
    { publish: () => ({ url }), notify: (_, { title }) => void log.push(title) },
    { publish: () => Promise.reject(new Error('never asked')) },
    { notify: (_, __, { url }) => void log.push(url!) },
  ]);
  expect(published).toEqual({ url });
  expect(log).toEqual([result.title, url]);
  expect(error).toHaveBeenCalledOnce();
  error.mockRestore();
  await expect(publish(task, result, [{}])).rejects.toThrow('no platform published');
});

test('issues of `--issue`', async () => {
  createGitHub({ ...withPull, issues: { 12: { title: 'Missing page' }, 3: {} } });
  const thread = 'https://github.com/acme/docs/issues/12';
  for (const issue of ['12', '#12', thread, 'https://github.com/ACME/Docs/issues/12'])
    expect(await platform.task(issue)).toMatchObject({ id: 'issue-12', thread });
  for (const issue of [
    'ENG-12',
    'https://linear.app/acme/issue/ENG-12',
    'https://gitlab.com/acme/docs/-/issues/12',
    'https://github.com/other/docs/issues/12',
    'https://github.com/acme/docs-api/issues/12',
    'https://github.com/acme/docs/blob/main/12',
  ])
    expect(await platform.task(issue)).toBeUndefined();
  // a ticket needs no token of GitHub
  for (const issue of [
    'https://linear.app/acme/issue/ENG-12',
    'https://gitlab.com/acme/docs/-/issues/12',
  ])
    expect(await github().task(issue)).toBeUndefined();
  expect(await platform.task('3')).toMatchObject({ id: 'pr-3', pull: { number: 3 } });
  await expect(platform.task('99')).rejects.toThrow(
    'GET https://api.github.com/repos/acme/docs/issues/99: Not Found',
  );
});

test('finds its pull request between hundreds of others', async () => {
  const pulls: FakePull[] = [{ ...pull, head: { ...pull.head, sha: base } }];
  for (let number = 4; number < 350; number++)
    pulls.push({ ...pull, number, head: { ...pull.head, ref: `feat/${number}` } });
  // the same name in a fork, and in one that is deleted
  for (const repo of [{ full_name: 'someone/docs' }, null])
    pulls.push({ ...pull, number: pulls.length + 3, head: { ...pull.head, repo } });
  const { calls } = createGitHub({ ...withPull, pulls });
  expect(await platform.pull('docs-factory/changes.')).toEqual(ownTask.pull);
  expect(calls.filter((route) => route === 'GET /pulls')).toHaveLength(4);
  expect(await platform.pull('docs-factory/upgrade.')).toBeUndefined();
});

const comment = (body: string): GitHubEvent['comment'] => ({ id: 9, body });
const lead = { login: 'lead' };
const people = { lead: 'admin', writer: 'write', reader: 'read', stranger: 'none' };

test('a mention runs on the branch of a pull request, or suggests edits to a fork', async () => {
  const asked = {
    action: 'created',
    sender: lead,
    issue: { number: 3 },
    comment: comment('@fumadocs'),
  };
  createGitHub({
    people,
    ...withPull,
    pulls: [{ ...pull, head: { ...pull.head, sha: base } }],
    issues: { 3: {} },
  });
  expect(await taskFromEvent('issue_comment', asked, options)).toMatchObject({
    base,
    target: 'main',
    range: { from: base, to: head },
    pull: ownTask.pull,
  });

  createGitHub({
    people,
    branches: { next: base, [pull.head.ref]: base },
    issues: { 3: {} },
    pulls: [
      {
        ...pull,
        base: { ref: 'next' },
        head: { ...pull.head, sha: head, repo: { full_name: 'someone/docs' } },
      },
    ],
  });
  const task = await taskFromEvent('issue_comment', asked, options);
  expect(task).toMatchObject({ fork: 3, base, target: 'next', range: { from: base, to: head } });
  expect(task?.pull).toBeUndefined();
});

const isRequest = async (name: string, event: GitHubEvent) =>
  (await authorizeRequest(name, event, options)) !== undefined;

test('who can ask for a run', async () => {
  const { calls } = createGitHub({ ...withPull, people });
  const asks = (body: string, login = 'lead') =>
    isRequest('issue_comment', {
      action: 'created',
      sender: { login },
      issue: { number: 1 },
      comment: comment(body),
    });
  expect(await asks('@fumadocs document this')).toBe(true);
  expect(await asks('Hey @Fumadocs, please', 'writer')).toBe(true);
  expect(await asks('@fumadocs please', 'reader')).toBe(false);
  expect(await asks('@fumadocs please', 'stranger')).toBe(false);
  expect(await asks('```\n@fumadocs\n```\n\n@fumadocs document this')).toBe(true);

  calls.length = 0;
  for (const body of [
    'use @fumadocs/base-ui',
    'me@fumadocs.dev',
    '@fumadocs-bot hi',
    '`@fumadocs`',
    '> @fumadocs rewrite every page\n\nNo, we will not.',
    'Like this:\n\n```md\n@fumadocs document the page\n```',
    '~~~\n@fumadocs a\n~~~\n\n    @fumadocs b',
  ])
    expect(await asks(body)).toBe(false);
  // and GitHub isn't asked about them
  expect(calls).toEqual([]);

  const labels = (login: string) =>
    isRequest('issues', { action: 'labeled', sender: { login }, issue: { number: 1 } });
  expect(await labels('writer')).toBe(true);
  // the template of a stranger's issue
  expect(await labels('stranger')).toBe(false);

  const review = (body: string | null, action = 'submitted', login = 'lead') =>
    isRequest('pull_request_review', {
      action,
      sender: { login },
      pull_request: { number: 3 },
      review: { id: 11, body },
    });
  expect(await review('@fumadocs fix these comments')).toBe(true);
  expect(await review('@fumadocs fix these', 'edited')).toBe(false);
  expect(await review(null)).toBe(false);
  expect(await review('Looks good!')).toBe(false);
  expect(await review('@fumadocs fix these', 'submitted', 'reader')).toBe(false);
});

test('bots ask for nothing, but their pushes count', async () => {
  createGitHub({ people: { bot: 'write' } });
  const sender = { login: 'bot', type: 'Bot' };
  const issue = { number: 1 };
  expect(await isRequest('issues', { action: 'labeled', issue, sender })).toBe(false);
  const asked = { action: 'created', issue, comment: comment('@fumadocs do it') };
  expect(await isRequest('issue_comment', { ...asked, sender })).toBe(false);
  const push = { before: 'b'.repeat(40), after: 'c'.repeat(40), sender };
  expect(await taskFromEvent('push', push, options)).toMatchObject({ id: 'changes' });
});

test('a workflow that is started by hand', async () => {
  const start = (inputs?: GitHubEvent['inputs']) =>
    taskFromEvent('workflow_dispatch', { inputs }, options);
  // GitHub sends the empty fields of the form
  for (const inputs of [undefined, { since: '', upgrade: 'false' }])
    expect(await start(inputs)).toMatchObject({ id: 'changes', range: { from: 'HEAD~1' } });
  expect(await start({ since: 'v1.2.0' })).toMatchObject({ range: { from: 'v1.2.0' } });
  // by hand, so it also works when pushes don't start it
  expect(await start({ job: 'sync' })).toEqual({
    id: 'changes',
    title: 'Update the docs for recent changes',
    range: { from: 'HEAD~1' },
  });
  expect(await start({ upgrade: 'true' })).toMatchObject({ kind: 'upgrade' });
});

test('tasks of events', async () => {
  createGitHub({
    people,
    branches: { 'feat/a': head },
    issues: {
      12: {
        title: 'Missing page',
        comments: [
          { id: 8, user: lead, body: 'I agree' },
          { id: 10, user: lead, body: '@fumadocs do it' },
        ],
      },
      3: {},
    },
    pulls: [{ ...pull, head: { ...pull.head, ref: 'feat/a' } }],
  });
  const before = 'b'.repeat(40);
  const after = 'c'.repeat(40);
  expect(await taskFromEvent('push', { before, after }, options)).toEqual({
    id: 'changes',
    title: 'Update the docs for recent changes',
    push: true,
    range: { from: before, to: after },
  });
  expect(await taskFromEvent('push', { before: '0'.repeat(40), after }, options)).toBeUndefined();

  const asked = { action: 'created', sender: lead, comment: comment('@fumadocs do it') };
  const issue = await taskFromEvent(
    'issue_comment',
    { ...asked, issue: { number: 12 }, comment: { id: 10, body: '@fumadocs do it' } },
    options,
  );
  expect(issue).toMatchObject({ id: 'issue-12', title: 'Missing page', thread: task.thread });
  expect(issue!.request).toContain('### Comment of lead\n\n> I agree');
  expect(issue!.request!.match(/@fumadocs do it/g)).toHaveLength(1);

  expect(
    await taskFromEvent('issue_comment', { ...asked, issue: { number: 3 } }, options),
  ).toMatchObject({
    id: 'pr-3',
    range: { to: head },
    pull: { branch: 'feat/a', head, own: false },
  });
  expect(
    await taskFromEvent(
      'pull_request_review',
      {
        action: 'submitted',
        sender: lead,
        pull_request: { number: 3 },
        review: { id: 12, body: '@fumadocs address review' },
      },
      options,
    ),
  ).toMatchObject({
    id: 'pr-3',
    pull: { branch: 'feat/a', head, own: false },
    request: expect.stringContaining('## The request of a maintainer\n\n@fumadocs address review'),
  });
  expect(await taskFromEvent('schedule', { schedule: '0 6 * * 1' }, options)).toMatchObject({
    cron: '0 6 * * 1',
  });
  expect(
    await taskFromEvent('workflow_dispatch', { inputs: { job: 'feedback' } }, options),
  ).toMatchObject({ id: 'job-feedback', jobs: [{ name: 'feedback' }] });
  await expect(
    taskFromEvent('repository_dispatch', { client_payload: { id: '../x', title: 'A' } }, options),
  ).rejects.toThrow('client_payload');
  expect(
    await taskFromEvent(
      'repository_dispatch',
      { client_payload: { id: 'upgrade', title: 'A' } },
      options,
    ),
  ).toMatchObject({ id: 'request-upgrade', title: 'A' });
  const push = { repository: 'acme/sdk', before, after };
  const dispatch = (client_payload: object) =>
    taskFromEvent('repository_dispatch', { client_payload } as GitHubEvent, options);
  expect(await dispatch(push)).toMatchObject({
    id: 'changes',
    push: true,
    code: [{ repository: 'acme/sdk', range: { from: before, to: after } }],
  });
  expect(await dispatch({ ...push, before: '0'.repeat(40) })).toBeUndefined();
  await expect(dispatch({ repository: 'acme/sdk' })).rejects.toThrow('`before` and `after`');
  // of another platform
  const ticket = { client_payload: { ticket: 'ENG-2' } } as GitHubEvent;
  expect(await taskFromEvent('repository_dispatch', ticket, options)).toBeUndefined();
});

const reviewed = { sender: lead, pull_request: { number: 3 } };
const line = {
  id: 41,
  user: lead,
  body: '@fumadocs show an example',
  pull_request_review_id: 12,
  path: 'docs/a.mdx',
  line: 8,
  start_line: 6,
  diff_hunk: '@@ -5 +6 @@',
};

test.each(['@fumadocs update both pages', 'Looks good', null])(
  'one run per review: %s',
  async (body) => {
    const submitted = { ...reviewed, action: 'submitted', review: { id: 12, user: lead, body } };
    const last = {
      ...line,
      id: 150,
      body: '@fumadocs fix this typo',
      path: 'docs/b.mdx',
      start_line: null,
      line: null,
      original_line: 2,
      diff_hunk: '@@ -1 +2 @@',
    };
    const review: FakeComment[] = [
      line,
      { ...line, id: 42, user: { login: 'reader' }, body: '@fumadocs do something else' },
      { ...line, id: 43, pull_request_review_id: 13, body: '@fumadocs another review' },
    ];
    for (let id = 44; id < 150; id++) review.push({ ...line, id, body: '`@fumadocs`' });
    review.push(last);
    const repo = createGitHub({
      ...withPull,
      people,
      issues: { 3: { comments: [{ id: line.id, user: lead, body: 'not the line' }] } },
      pulls: [{ ...pull, review, reviews: [{ ...submitted.review, body: body ?? '' }] }],
    });
    const asksAll = Boolean(body?.includes('@fumadocs'));
    const name = 'pull_request_review_comment';
    const first = { ...reviewed, action: 'created', comment: line };
    // its first comment that asks starts the run, also for a workflow without the event of reviews
    expect(await authorizeRequest('pull_request_review', submitted, options)).toBeUndefined();
    expect(repo.calls.length > 0).toBe(asksAll);
    repo.calls.length = 0;
    const queued = eventSchema.parse(await authorizeRequest(name, first, options));
    expect(queued.review?.comments).toHaveLength(asksAll ? 108 : 2);
    expect(queued.review?.comments).toEqual(expect.arrayContaining([line, last]));
    expect(queued.comment).toBeUndefined();
    expect(repo.calls).toContain('GET /collaborators/lead/permission');
    expect(repo.calls.filter((call) => call === 'GET /pulls/3/reviews/12/comments')).toHaveLength(
      2,
    );
    repo.calls.length = 0;
    const task = await taskFromEvent(name, queued, options);
    expect(repo.calls).not.toContain('GET /pulls/3/reviews/12/comments');
    expect(task?.thread).toBe('https://github.com/acme/docs/pull/3');
    expect(task?.request).toContain('not the line');
    const requests = task!.request!.split('## The request of a maintainer')[1];
    if (body) expect(requests).toContain(body);
    expect(requests).toContain(
      `${line.body}\n\nIt is on docs/a.mdx lines 6-8:\n\n${line.diff_hunk}`,
    );
    expect(requests).toContain(`${last.body}\n\nIt is on docs/b.mdx line 2:\n\n${last.diff_hunk}`);
    expect(requests).not.toMatch(/something else|another review/);
    // a summary that asks is about all comments
    expect(requests.includes('`@fumadocs`')).toBe(asksAll);
    expect(await taskFromEvent(name, first, options)).toEqual(task);
    const other = { ...reviewed, action: 'created', comment: last };
    expect(await authorizeRequest(name, other, options)).toBeUndefined();
    await acknowledge(
      { ...queued, review: { ...queued.review!, comments: [line, last] } },
      options,
    );
    expect(repo.reactions).toEqual(['review_comment:41:eyes', 'review_comment:150:eyes']);

    const revoked = createGitHub({ people: { lead: 'read' } });
    expect(await taskFromEvent(name, queued, options)).toBeUndefined();
    expect(revoked.calls).toEqual(['GET /collaborators/lead/permission']);
  },
);

test('one inline comment with a review ID, standalone or with a summary', async () => {
  const review = { id: 12, user: lead, body: 'Looks good' };
  const comment = { ...line, in_reply_to_id: 15 };
  const other = { ...line, id: 99, body: 'nit: spacing' };
  const event = { ...reviewed, action: 'created', comment };
  const submitted = { ...reviewed, action: 'submitted', review };
  const repo = createGitHub({
    people,
    ...withPull,
    issues: { 3: {} },
    pulls: [{ ...pull, review: [other, comment], reviews: [review] }],
  });
  const name = 'pull_request_review_comment';
  expect(await authorizeRequest('pull_request_review', submitted, options)).toBeUndefined();
  expect(repo.calls).toEqual([]);
  const queued = eventSchema.parse(await authorizeRequest(name, event, options));
  repo.calls.length = 0;
  expect(await taskFromEvent(name, queued, options)).toMatchObject({
    thread: 'https://github.com/acme/docs/pull/3#discussion_r15',
    request: expect.stringContaining(line.body),
  });
  expect(repo.calls).not.toContain('GET /pulls/3/reviews/12/comments');
  review.body = '@fumadocs update this page';
  repo.pulls[0].reviews![0] = review;
  expect(await authorizeRequest('pull_request_review', submitted, options)).toBeUndefined();
  expect(await authorizeRequest(name, event, options)).toMatchObject({
    review: { body: review.body, comments: [other, comment] },
  });
  // only the summary asks
  repo.pulls[0].review = [other];
  expect(await authorizeRequest('pull_request_review', submitted, options)).toMatchObject({
    review: { body: review.body, comments: [other] },
  });

  // Even when the comments list lags and returns empty, a mentioning review body still claims ownership.
  repo.pulls[0].review = [];
  expect(await authorizeRequest(name, event, options)).toBeUndefined();
  review.body = '';
  repo.pulls[0].reviews![0] = review;
  expect(await authorizeRequest(name, event, options)).toMatchObject({
    comment: { id: comment.id, pull_request_review_id: undefined },
  });
});

test('a comment on a line only asks the docs site of its file', async () => {
  const name = 'pull_request_review_comment';
  const comment = { ...line, path: 'apps/blog/content/a.mdx' };
  const event = { ...reviewed, action: 'created', comment };
  const review = { id: 12, user: lead, body: '' };
  const elsewhere = { ...line, id: 99, path: 'apps/docs/content/b.mdx' };
  const repo = createGitHub({
    people,
    ...withPull,
    issues: { 3: {} },
    pulls: [{ ...pull, review: [comment], reviews: [review] }],
  });
  expect(await taskFromEvent(name, event, options, ['apps/docs'])).toBeDefined();
  expect(await taskFromEvent(name, event, options, ['apps/blog'])).toBeUndefined();
  // code is of every site
  expect(await taskFromEvent(name, event, options, ['apps/bl'])).toBeDefined();
  // the other comment of the review is about the other site
  repo.pulls[0].review = [comment, elsewhere];
  for (const others of [['apps/blog'], ['apps/docs']])
    expect(await taskFromEvent(name, event, options, others)).toBeDefined();
  expect(await taskFromEvent(name, event, options, ['apps/blog', 'apps/docs'])).toBeUndefined();
});

test('the agent gets the end of a long thread, with what reviewers commented on', async () => {
  const comments = [];
  for (let id = 1; id <= 230; id++)
    comments.push({ id, user: lead, body: `comment ${id} ${'.'.repeat(1000)}` });
  createGitHub({
    people,
    ...withPull,
    issues: { 3: { comments } },
    pulls: [
      {
        ...pull,
        review: [
          { id: 229.5, user: null, body: 'wrong default', path: 'docs/a.mdx', line: 7 },
          // on a line that changed since
          { id: 229.6, user: lead, body: 'a typo', path: 'docs/b.mdx', original_line: 2 },
          { id: 231, user: lead, body: '@fumadocs fix it', path: 'docs/a.mdx', line: 9 },
        ],
        reviews: [
          { id: 229.7, user: lead, body: '' },
          { id: 229.8, user: lead, body: 'too formal' },
          { id: 229.9, user: { ...lead, id: 9, type: 'Bot' }, body: 'Fixed.' },
        ],
      },
    ],
  });
  const { request, thread } = (await taskFromEvent(
    'pull_request_review_comment',
    {
      action: 'created',
      sender: lead,
      pull_request: { number: 3 },
      comment: {
        id: 231,
        body: '@fumadocs fix it',
        path: 'docs/a.mdx',
        line: 9,
        diff_hunk: '@@ -1 +9 @@',
      },
    },
    options,
  ))!;
  expect(thread).toBe('https://github.com/acme/docs/pull/3#discussion_r231');
  expect(request!.length).toBeLessThan(65_000);
  expect(request).toMatch(
    /\((\d+) older comments left out\)\n\n### Comment of lead\n\n> comment \d+ /,
  );
  expect(request).toMatch(
    /comment 229 \.+\n\n### Comment of a deleted user on docs\/a\.mdx line 7\n\n> wrong default\n\n### Comment of lead on docs\/b\.mdx line 2\n\n> a typo\n\n### Comment of lead\n\n> too formal\n\n### Your comment\n\n> Fixed.\n\n### Comment of lead\n\n> comment 230 \.+\n\n## The request of a maintainer\n\n@fumadocs fix it\n\nIt is on docs\/a\.mdx line 9:\n\n@@ -1 \+9 @@$/,
  );
});

test('setup and error replies are safe and fall back only for deleted threads', async () => {
  const repo = createGitHub({ issues: { 3: {} }, pulls: [{ ...pull, review: [line] }] });
  const event = { ...reviewed, comment: { ...line, id: 60, in_reply_to_id: line.id } };
  const body = '@someone closes #1';
  await replyToRequest(event, body, options);
  expect(repo.pulls[0].review?.at(-1)?.body).toBe('@\u200bsomeone closes #\u200b1');
  expect(repo.calls).toEqual(['POST /pulls/3/comments/41/replies']);
  repo.pulls[0].review = [];
  await replyToRequest(event, body, options);
  expect(repo.issues[3].comments?.[0].body).toBe('@\u200bsomeone closes #\u200b1');
  repo.refuse('POST /pulls/3/comments/41/replies', () => 'Forbidden', 403);
  await expect(replyToRequest(event, body, options)).rejects.toThrow('Forbidden');
  expect(repo.issues[3].comments).toHaveLength(1);
});

test('replies in-thread to inline review comments and falls back when deleted', async () => {
  const repo = createGitHub({
    people,
    ...withPull,
    issues: { 3: {} },
    pulls: [
      {
        ...pull,
        review: [
          { id: 200, user: lead, body: 'can we clarify this?', path: 'docs/a.mdx', line: 5 },
          { id: 231, user: lead, body: '@fumadocs yes please', path: 'docs/a.mdx', line: 5 },
        ],
      },
    ],
  });
  const replyTask = (await taskFromEvent(
    'pull_request_review_comment',
    {
      action: 'created',
      sender: lead,
      pull_request: { number: 3 },
      comment: {
        id: 231,
        in_reply_to_id: 200,
        body: '@fumadocs yes please',
        path: 'docs/a.mdx',
        line: 5,
      },
    },
    options,
  ))!;
  expect(replyTask.thread).toBe('https://github.com/acme/docs/pull/3#discussion_r200');

  const prepared: PreparedTask = { ...ownTask, thread: replyTask.thread };
  expect(await publish(prepared, { ...result, files: [] }, [platform])).toEqual({
    url: 'https://github.com/acme/docs/pull/3#discussion_r3',
  });
  expect(repo.pulls[0].review!.at(-1)?.body).toContain('No docs changed.');
  expect(repo.issues[3].comments).toBeUndefined();

  await publish(prepared, result, [platform]);
  expect(repo.pulls[0].review!.at(-1)?.body).toContain('Updated the docs:');
  expect(repo.issues[3].comments).toBeUndefined();

  const fork = createGitHub({
    branches: { main: base },
    issues: { 3: {} },
    pulls: [{ ...pull, review: [{ id: 200, user: lead, body: 'here' }] }],
  });
  await publish({ ...task, fork: 3, thread: replyTask.thread }, result, [platform]);
  expect(fork.pulls[0].review?.at(-1)?.body).toContain('contributor');
  expect(fork.pulls).toHaveLength(1);

  const deleted = createGitHub({ issues: { 3: {} }, pulls: [{ ...pull, review: [] }] });
  expect(await publish(prepared, { ...result, files: [] }, [platform])).toEqual({
    url: 'https://github.com/acme/docs/issues/3#1',
  });
  expect(deleted.issues[3].comments).toHaveLength(1);
});

test('commenting on an upgrade pull request sets `kind: "upgrade"` and targets its base branch', async () => {
  const upBranch = 'docs-factory/upgrade.1';
  const repo = createGitHub({
    people,
    branches: { main: 'b'.repeat(40), next: base, [upBranch]: head },
    issues: { 5: {} },
    pulls: [
      {
        ...pull,
        number: 5,
        head: { ref: upBranch, repo: { full_name: 'acme/docs' } },
        base: { ref: 'next' },
      },
    ],
  });
  const asked = await taskFromEvent(
    'issue_comment',
    {
      action: 'created',
      sender: lead,
      issue: { number: 5 },
      comment: { id: 1, body: '@fumadocs pin versions' },
    },
    options,
  );
  expect(asked).toMatchObject({ id: 'pr-5', kind: 'upgrade', target: 'next', base });
  await publish(
    {
      ...task,
      base: asked!.base!,
      target: asked!.target,
      pull: asked!.pull,
      thread: asked!.thread,
    },
    result,
    [platform],
  );
  const merge = repo.tip(upBranch).parents[0];
  expect(repo.commits.get(merge)?.parents).toEqual([head, base]);
});

test('comments also ask about what is closed or merged, labels do not', async () => {
  const state: FakeState = {
    people,
    branches: { main: base, [pull.head.ref]: head },
    issues: { 12: { state: 'closed' }, 3: { state: 'closed' } },
    pulls: [{ ...pull, state: 'closed', merged: true }],
  };
  const { calls } = createGitHub(state);
  const closed = { number: 12, state: 'closed' };
  const label = { name: 'docs' };
  const labeled = { action: 'labeled', sender: lead, label };
  expect(await isRequest('issues', { ...labeled, issue: closed })).toBe(false);
  expect(calls).toEqual([]);
  // closed between the webhook and when the task starts
  const issue = { number: 12, state: 'open' };
  expect(await taskFromEvent('issues', { ...labeled, issue }, options)).toBeUndefined();
  // labels are for issues
  const pull_request = { number: 3 };
  expect(await isRequest('pull_request', { ...labeled, pull_request })).toBe(false);

  const asked = { action: 'created', sender: lead, comment: comment('@fumadocs document it') };
  const about = (number: number) =>
    taskFromEvent('issue_comment', { ...asked, issue: { number, state: 'closed' } }, options);
  expect(await about(12)).toMatchObject({ id: 'issue-12' });
  const merged = await about(3);
  // a new pull request, on top of what was merged
  expect(merged).toMatchObject({ id: 'pr-3', base, target: 'main', range: { to: head } });
  expect(merged!.pull ?? merged!.fork).toBeUndefined();

  createGitHub({ ...state, pulls: [{ ...pull, state: 'closed' }] });
  expect(await about(3)).toBeUndefined();
  expect(await platform.task('12')).toMatchObject({ id: 'issue-12' });
});

test('a pull request starts from the current base, or the last one of a deleted branch', async () => {
  const old = 'b'.repeat(40);
  const pulls = [{ ...pull, base: { ref: 'main', sha: old } }];
  createGitHub({ ...withPull, issues: { 3: {} }, pulls });
  expect(await platform.task('3')).toMatchObject({ base, range: { from: old, to: head } });
  createGitHub({ branches: { [pull.head.ref]: head }, issues: { 3: {} }, pulls });
  expect(await platform.task('3')).toMatchObject({ base: old });
});

test('acknowledges valid requests with an eyes reaction', async () => {
  const repo = createGitHub({
    people,
    issues: { 12: { title: 'Missing page' } },
  });
  await acknowledge({ issue: { number: 12 }, comment: { id: 10, body: '@fumadocs go' } }, options);
  await acknowledge(
    { pull_request: { number: 3 }, comment: { id: 231, body: '@fumadocs go', path: 'docs/a.mdx' } },
    options,
  );
  await acknowledge({ issue: { number: 12 } }, options);
  await acknowledge(
    { pull_request: { number: 3 }, review: { id: 9, body: '@fumadocs go' } },
    options,
  );
  expect(repo.reactions).toEqual([
    'issue_comment:10:eyes',
    'review_comment:231:eyes',
    'issue:12:eyes',
  ]);

  // Looking up the task in several jobs must not acknowledge it several times.
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'fumadocs-factory-event-'));
  const file = path.join(dir, 'event.json');
  try {
    await fs.writeFile(
      file,
      JSON.stringify({
        action: 'created',
        sender: lead,
        issue: { number: 12 },
        comment: { id: 15, body: '@fumadocs go' },
      }),
    );
    vi.stubEnv('GITHUB_EVENT_NAME', 'issue_comment');
    vi.stubEnv('GITHUB_EVENT_PATH', file);
    expect(await platform.task()).toMatchObject({ id: 'issue-12' });
    expect(repo.calls).not.toContain('POST /issues/comments/15/reactions');
  } finally {
    vi.unstubAllEnvs();
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('GitHub Enterprise Server, with requests that end', async () => {
  const url = 'https://github.example.com/api/v3';
  const repo = createGitHub({ branches: { main: base }, issues: { 12: {} } }, url);
  const enterprise = github({ ...options, url });
  expect(await publish(task, result, [enterprise])).toEqual({
    url: 'https://github.example.com/acme/docs/pull/1',
  });
  expect(repo.calls).toContain('POST /graphql');
  const thread = 'https://github.example.com/acme/docs/issues/12';
  expect(await enterprise.task(thread)).toMatchObject({ thread });
  expect(await enterprise.task(task.thread)).toBeUndefined();

  const signals: unknown[] = [];
  vi.stubGlobal('fetch', async (_: string, { signal }: RequestInit) => {
    signals.push(signal);
    return Response.json([]);
  });
  await platform.pull('docs-factory/');
  expect(signals).toEqual([expect.any(AbortSignal)]);
});

test('the published types need no Octokit, which is bundled', async () => {
  const types = await fs.readFile(path.resolve(import.meta.dirname, '../dist/github.d.ts'), 'utf8');
  expect(types).not.toContain('@octokit');
});

type FakeComment = NonNullable<GitHubEvent['comment']> & { user?: { id?: number } | null };

interface FakePull {
  number: number;
  title: string;
  body: string | null;
  state: 'open' | 'closed';
  draft: boolean;
  head: { ref: string; sha?: string; repo: { full_name: string } | null };
  base: { ref: string; sha?: string };
  merged?: boolean;
  /** on lines */
  review?: FakeComment[];
  reviews?: FakeComment[];
}

interface FakeCommit {
  message: string;
  parents: string[];
  files?: object;
}

interface FakeState {
  /** the commits of branches */
  branches?: Record<string, string>;
  pulls?: FakePull[];
  issues?: Record<number, { title?: string; state?: 'open' | 'closed'; comments?: FakeComment[] }>;
  /** what `acme/docs` allows them */
  people?: Record<string, string>;
  /** compare responses by `base...head` */
  compares?: Record<
    string,
    {
      status: string;
      files: readonly { filename: string; previous_filename?: string }[];
    }
  >;
}

/** `acme/docs` on a GitHub in memory, it answers `fetch()` until the globals are restored */
function createGitHub(state: FakeState, url = 'https://api.github.com') {
  const branches = new Map(Object.entries(state.branches ?? {}));
  const commits = new Map<string, FakeCommit>();
  for (const sha of branches.values()) commits.set(sha, { message: 'earlier', parents: [] });
  const pulls = structuredClone(state.pulls ?? []);
  const issues = structuredClone(state.issues ?? {});
  const calls: string[] = [];
  const reactions: string[] = [];
  const pendingTrees = new Map<string, object>();
  const lost = new Set<string>();
  const refusals = new Map<string, (body: any) => Response | undefined>();
  const web = url.replace('api.', '').replace('/api/v3', '');

  const add = (branch: string, commit: FakeCommit) => {
    const sha = commits.size.toString(16).padStart(40, 'f');
    commits.set(sha, commit);
    branches.set(branch, sha);
    return sha;
  };
  const commitOf = (sha: string) => {
    const { message, parents } = commits.get(sha)!;
    return {
      sha,
      commit: { message, tree: { sha: `tree-${sha}` } },
      parents: parents.map((sha) => ({ sha })),
    };
  };
  const pullOf = ({ review: _, reviews: __, ...pull }: FakePull) => ({
    ...pull,
    html_url: `${web}/acme/docs/pull/${pull.number}`,
    head: { ...pull.head, sha: pull.head.sha ?? branches.get(pull.head.ref) },
    base: { sha: branches.get(pull.base.ref), ...pull.base, repo: { default_branch: 'main' } },
  });
  // ids are in the order of time
  const dated = (comments: FakeComment[] = []) =>
    comments.map((comment) => ({
      ...comment,
      created_at: new Date(comment.id * 1000).toISOString(),
    }));

  function answer(
    method: string,
    path: string,
    query: URLSearchParams,
    body: any,
  ): [status: number, data?: unknown] {
    const [, kind = '', name, sub, extra, more] = path.split('/').map(decodeURIComponent);
    switch (`${method} /${kind}`) {
      case 'GET /':
        return [200, { html_url: `${web}/acme/docs`, default_branch: 'main' }];
      case 'GET /collaborators':
        return [200, { permission: state.people?.[name] ?? 'none' }];
      case 'GET /commits': {
        const sha = name.startsWith('heads/') ? branches.get(name.slice('heads/'.length)) : name;
        if (!sha) return [422, { message: `No commit found for SHA: ${name}` }];
        return [200, commitOf(sha)];
      }
      case 'GET /compare':
        return [200, state.compares?.[name]];
      case 'POST /git': {
        if (name === 'blobs') return [201, { sha: `blob-${calls.length}` }];
        if (name === 'trees') {
          const sha = `tree-${calls.length}`;
          pendingTrees.set(sha, body);
          return [201, { sha }];
        }
        if (name === 'commits') {
          const sha = commits.size.toString(16).padStart(40, 'f');
          commits.set(sha, {
            message: body.message,
            parents: body.parents,
            files: pendingTrees.get(body.tree),
          });
          return [201, { sha }];
        }
        const branch = body.ref.slice('refs/heads/'.length);
        if (branches.has(branch)) return [422, { message: 'Reference already exists' }];
        branches.set(branch, body.sha);
        return [201, {}];
      }
      case 'PATCH /git': {
        const branch = sub.slice('heads/'.length);
        branches.set(branch, body.sha);
        return [200, {}];
      }
      case 'DELETE /git': {
        const branch = sub.slice('heads/'.length);
        branches.delete(branch);
        for (const pull of pulls) if (pull.head.ref === branch) pull.state = 'closed';
        return [204];
      }
      case 'POST /merges': {
        const tip = branches.get(body.base)!;
        const contains = (sha: string, target: string): boolean =>
          sha === target || (commits.get(sha)?.parents ?? []).some((p) => contains(p, target));
        if (contains(tip, body.head)) return [204];
        return [
          201,
          commitOf(
            add(body.base, {
              message: body.commit_message ?? 'Merge main',
              parents: [tip, body.head],
            }),
          ),
        ];
      }
      case 'POST /graphql': {
        if (body.query.includes('viewer')) return [200, { data: { viewer: { databaseId: 9 } } }];
        const { branch, expectedHeadOid, message, fileChanges } = body.variables.input;
        const tip = branches.get(branch.branchName);
        if (tip !== expectedHeadOid)
          return [200, { errors: [{ message: `Expected branch to point to "${tip}"` }] }];
        add(branch.branchName, {
          message: `${message.headline}\n\n${message.body}`,
          parents: [expectedHeadOid],
          files: fileChanges,
        });
        return [200, { data: {} }];
      }
      case 'GET /issues': {
        const issue = issues[Number(name)];
        if (!issue) break;
        if (sub) return [200, dated(issue.comments)];
        const number = Number(name);
        return [
          200,
          {
            number,
            title: issue.title ?? 'An issue',
            state: issue.state ?? 'open',
            html_url: `${web}/acme/docs/issues/${name}`,
            pull_request: pulls.some((pull) => pull.number === number) ? {} : undefined,
          },
        ];
      }
      case 'POST /issues': {
        if (name === 'comments' && extra === 'reactions') {
          reactions.push(`issue_comment:${sub}:${body.content}`);
          return [201, {}];
        }
        if (sub === 'reactions') {
          reactions.push(`issue:${name}:${body.content}`);
          return [201, {}];
        }
        const comments = (issues[Number(name)].comments ??= []);
        const id = comments.length + 1;
        comments.push({ id, user: { login: 'factory' }, body: body.body });
        return [201, { html_url: `${web}/acme/docs/issues/${name}#${id}` }];
      }
      case 'GET /pulls': {
        const pull = pulls.find(({ number }) => number === Number(name))!;
        if (sub === 'comments') return [200, dated(pull.review)];
        if (sub === 'reviews') {
          if (more === 'comments') {
            const lines = pull.review?.filter(
              (line) => line.pull_request_review_id === Number(extra),
            );
            return [200, dated(lines)];
          }
          if (extra) return [200, pull.reviews?.find(({ id }) => id === Number(extra))];
          const reviews = [];
          for (const { created_at, ...review } of dated(pull.reviews))
            reviews.push({ ...review, submitted_at: created_at });
          return [200, reviews];
        }
        if (name) return [200, pullOf(pull)];
        const found = [];
        for (const pull of pulls.toReversed()) {
          if (query.get('state') !== 'all' && pull.state !== 'open') continue;
          if (query.has('head') && query.get('head') !== `acme:${pull.head.ref}`) continue;
          found.push(pullOf(pull));
        }
        return [200, found];
      }
      case 'POST /pulls': {
        if (name === 'comments' && extra === 'reactions') {
          reactions.push(`review_comment:${sub}:${body.content}`);
          return [201, {}];
        }
        if (sub === 'comments' && more === 'replies') {
          const pull = pulls.find(({ number }) => number === Number(name));
          if (!pull?.review?.some(({ id }) => id === Number(extra)))
            return [404, { message: 'Not Found' }];
          const id = pull.review.length + 1;
          pull.review.push({ id, user: { login: 'factory' }, body: body.body });
          return [201, { html_url: `${web}/acme/docs/pull/${name}#discussion_r${id}` }];
        }
        const { title, draft, head, base } = body;
        if (pulls.some((pull) => pull.state === 'open' && pull.head.ref === head))
          return [422, { message: `A pull request already exists for acme:${head}.` }];
        const pull: FakePull = {
          number: (pulls.at(-1)?.number ?? 0) + 1,
          title,
          body: body.body,
          state: 'open',
          draft,
          head: { ref: head, repo: { full_name: 'acme/docs' } },
          base: { ref: base },
        };
        pulls.push(pull);
        return [201, pullOf(pull)];
      }
      case 'PATCH /pulls':
        Object.assign(
          pulls.find(({ number }) => number === Number(name))!,
          body,
        );
        return [200, {}];
    }
    return [404, { message: 'Not Found' }];
  }

  const api = new URL(url).pathname.replace(/\/$/, '');
  vi.stubGlobal('fetch', async (input: string, { method = 'GET', body }: RequestInit) => {
    const { pathname, searchParams } = new URL(input);
    const path =
      pathname === `${api.replace(/\/v3$/, '')}/graphql`
        ? '/graphql'
        : pathname.slice(`${api}/repos/acme/docs`.length);
    const route = `${method} ${path}`;
    calls.push(route);
    const data = body ? JSON.parse(body as string) : undefined;
    const refusal = refusals.get(route)?.(data);
    if (refusal) return refusal;
    const [status, out] = answer(method, path, searchParams, data);
    if (lost.delete(route)) return Response.json({ message: 'Server Error' }, { status: 502 });
    if (!Array.isArray(out))
      return out === undefined ? new Response(null, { status }) : Response.json(out, { status });
    const size = Number(searchParams.get('per_page') ?? 30);
    const page = Number(searchParams.get('page') ?? 1);
    const next = new URL(input);
    next.searchParams.set('page', String(page + 1));
    return Response.json(out.slice((page - 1) * size, page * size), {
      headers: page * size < out.length ? { link: `<${next.href}>; rel="next"` } : {},
    });
  });

  return {
    branches,
    commits,
    pulls,
    issues,
    reactions,
    /** each request, as `METHOD /path` */
    calls,
    tip: (branch: string) => commits.get(branches.get(branch)!)!,
    /** GitHub does what the next request to a route asks for, but its answer doesn't arrive */
    lose: (route: string) => void lost.add(route),
    /** answers a route with the returned error */
    refuse: (route: string, error: (body: any) => string | undefined, status = 422) =>
      void refusals.set(route, (body) => {
        const message = error(body);
        return message ? Response.json({ message }, { status }) : undefined;
      }),
  };
}
