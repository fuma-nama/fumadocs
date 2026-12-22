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

interface ChangeOptions {
  /** paths and globs of the docs, only the names of these are shown */
  include?: string[];
  /** characters for the patches */
  room?: number;
  /** the name of another repository than the one of the docs */
  repository?: string;
}

/**
 * The commits of a range in Markdown, empty when they change no code.
 *
 * @param ignore - paths and globs to leave out
 */
export async function describeChange(
  git: Git,
  range: Range,
  ignore: string[],
  { include, room = maxPatches, repository }: ChangeOptions = {},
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
  const diff = (...args: string[]) =>
    git(
      ...['--literal-pathspecs', '-c', 'core.quotePath=false', 'diff', '--no-ext-diff'],
      ...['--no-color', '-M', '--submodule=short', base, to, ...args],
    );
  const names = (await diff('-z', '--numstat')).split('\0');
  const files: { file: string; paths: string[]; lines: number; test: number }[] = [];
  let docs = '';
  for (let i = 0; i + 1 < names.length; i++) {
    const [added, removed] = names[i].split('\t', 2);
    const name = names[i].slice(added.length + removed.length + 2);
    // a rename has no name in the record, its old and new names follow
    const paths = name ? [name] : [names[++i], names[++i]];
    const file = paths[paths.length - 1];
    if (matches(file, generated) || matches(file, ignore)) continue;
    if (include && matches(file, include)) {
      if (docs.length < maxCut) {
        const old = paths[0];
        const renamed = old !== file && matches(old, include) && !matches(old, ignore);
        docs += `- ${renamed ? `${old} → ` : ''}${file}\n`;
      }
      continue;
    }
    // binary files have `-`
    const lines = Number(added) + Number(removed) || 0;
    files.push({ file, paths, lines, test: Number(matches(file, tests)) });
  }
  if (files.length === 0) return '';

  // tests last, then small patches first, so that neither hides the others
  files.sort((a, b) => a.test - b.test || a.lines - b.lines);
  let shown = '';
  let cut = '';
  let more = 0;
  for (const { file, paths, lines } of files) {
    // few patches are smaller, with the name 3 times in the header and context around the lines
    const patch = 3 * (lines + file.length) + 100 > room ? '' : await diff('--', ...paths);
    if (patch && patch.length <= room) {
      room -= patch.length;
      shown += patch;
    } else if (cut.length < maxCut) cut += `- ${file}\n`;
    else more++;
  }

  const command = repository ? `git -C ${git.root}` : 'git';
  const source = repository ? ` of ${repository}` : '';
  const commits = await listCommits(git, `${base}..${head}`, command);
  let out = '';
  if (docs)
    out += `## Docs already changed\n\nCheck these edits before writing. Preserve what is already correct. Read the changes with \`git diff ${base} ${to} -- <file>\`:\n\n${docs}\n`;
  if (commits) out += `## Commits${source}\n\n${commits}\n`;
  if (shown) out += `## Diff${source}\n\n${shown}\n`;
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
