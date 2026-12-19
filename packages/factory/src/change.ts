import { commit, type Git, snapshot } from './git';
import { matches, type Range } from './task';

/** with half of it, agents spent more steps on large changes, to read the rest on their own */
export const maxPatches = 60_000;
const maxLog = 6000;
const maxCommits = 20_000;
const maxCut = 10_000;

const generated = [
  '**/{npm-shrinkwrap.json,bun.lockb,go.sum}',
  '**/*{.,-}lock.{json,yaml,yml}',
  '**/*.{lock,snap,map,tsbuildinfo}',
  '**/*.min.*',
  '**/{dist,.next,.source,.turbo}/**',
];

const tests = ['**/{test,tests,__tests__,fixtures}/**', '**/*.{test,spec}.*'];

const escapes: Record<string, string> = {
  a: '\x07',
  b: '\b',
  t: '\t',
  n: '\n',
  v: '\v',
  f: '\f',
  r: '\r',
};

/** Git quotes a name with `"`, `\` or a control character like a string of C, so other names have no `\` */
const unquote = (_: string, code: string) =>
  code.length === 3 ? String.fromCharCode(parseInt(code, 8)) : (escapes[code] ?? code);

/**
 * The commits of a range in Markdown, empty when they change no code.
 *
 * @param ignore - paths and globs to leave out
 * @param room - characters for the patches
 * @param repository - the name of another repository than the one of the docs
 */
export async function describeChange(
  git: Git,
  range: Range,
  ignore: string[],
  room = maxPatches,
  repository?: string,
): Promise<string> {
  const head = await commit(git, range.to ?? 'HEAD');
  const from = await commit(git, range.from);
  const base = (
    await git('merge-base', from, head).catch(async (cause: unknown) => {
      // the history was replaced
      if ((await git('rev-parse', '--is-shallow-repository')).trim() === 'false') return from;
      const message = `the clone has no common history of ${range.from} and ${range.to ?? 'HEAD'}, fetch all of it with \`git fetch --unshallow\``;
      throw new Error(message, { cause });
    })
  ).trim();
  const to = range.to ? head : await snapshot(git);
  const diff = await git(
    ...['-c', 'core.quotePath=false', 'diff', '--no-ext-diff', '--no-color', '-M'],
    ...['--src-prefix=a/', '--dst-prefix=b/', '--submodule=short', base, to],
  );
  const patches: { file: string; patch: string; test: number }[] = [];
  for (const patch of diff.split(/^(?=diff --git )/m)) {
    const file = / "?b\/(.+?)"?$/m.exec(patch)?.[1].replace(/\\([0-7]{3}|.)/g, unquote);
    if (file && !matches(file, generated) && !matches(file, ignore))
      patches.push({ file, patch, test: Number(matches(file, tests)) });
  }
  if (patches.length === 0) return '';

  // tests last, then small patches first, so that neither hides the others
  patches.sort((a, b) => a.test - b.test || a.patch.length - b.patch.length);
  let shown = '';
  let cut = '';
  let more = 0;
  for (const { file, patch } of patches) {
    room -= patch.length;
    if (room >= 0) shown += patch;
    else if (cut.length < maxCut) cut += `- ${file}\n`;
    else more++;
  }

  const command = repository ? `git -C ${git.root}` : 'git';
  const commits = await listCommits(git, `${base}..${head}`, command);
  let out = '';
  if (commits) out += `## Commits${repository ? ` of ${repository}` : ''}\n\n${commits}\n`;
  if (shown) out += `## Diff${repository ? ` of ${repository}` : ''}\n\n${shown}\n`;
  if (cut)
    out += `These files changed too, read them with \`${command} diff ${base} ${to} -- <file>\`:\n\n${cut}`;
  if (more) out += `- ${more} more, see \`${command} diff --name-only ${base} ${to}\`\n`;
  return out;
}

async function listCommits(git: Git, range: string, command: string): Promise<string> {
  const log = await git('log', '--no-merges', '-z', '--format=format:- %h %B', range);
  let room = maxLog;
  let out = '';
  let older = 0;
  for (const message of log ? log.split('\0') : []) {
    const text = message.replace(/\n{2,}/g, '\n').trim();
    const [subject] = text.split('\n', 1);
    // each commit is in the list, also when there is no room for the rest of its message
    const start = room > subject.length ? text.slice(0, room).toWellFormed() : subject;
    room -= start.length;
    if (out.length < maxCommits) out += `${start}\n`;
    else older++;
  }
  if (older) out += `- ${older} older ones, see \`${command} log --oneline ${range}\`\n`;
  if (room <= 0) out += `\nSome messages are cut, see \`${command} show -s <commit>\`.\n`;
  return out;
}
