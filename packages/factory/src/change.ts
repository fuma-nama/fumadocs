import { commit, type Git, snapshot } from './git';
import { matches, type Task } from './task';

/** With half of it, agents took 40% more steps to read the rest on their own, and cost more. */
const maxPatches = 60_000;
const maxLog = 6000;
const maxCut = 10_000;

const generated = [
  '**/{package-lock,npm-shrinkwrap}.json',
  '**/{pnpm-lock.yaml,bun.lockb,go.sum}',
  '**/*.{lock,snap,map,tsbuildinfo}',
  '**/*.min.*',
  '**/{dist,.next,.source,.turbo}/**',
];

/**
 * The commits of a task in Markdown, `undefined` when they change no code.
 *
 * @param ignore - paths and globs to leave out
 */
export async function describeChange(
  git: Git,
  range: NonNullable<Task['range']>,
  ignore: string[],
): Promise<string | undefined> {
  const head = await commit(git, range.to ?? 'HEAD');
  const from = await commit(git, range.from);
  const base = (
    await git('merge-base', from, head).catch((cause: unknown) => {
      const message = `the clone has no common history of ${range.from} and ${range.to ?? 'HEAD'}, fetch all of it with \`git fetch --unshallow\``;
      throw new Error(message, { cause });
    })
  ).trim();
  const to = range.to ? head : await snapshot(git);
  const diff = await git(
    ...['-c', 'core.quotePath=false', 'diff', '--no-ext-diff', '--no-color', '-M'],
    ...['--src-prefix=a/', '--dst-prefix=b/', '--submodule=short', base, to],
  );
  const patches: { file: string; patch: string }[] = [];
  for (const patch of diff.split(/^(?=diff --git )/m)) {
    const file = / b\/(.+)$/m.exec(patch)?.[1];
    if (file && !matches(file, generated) && !matches(file, ignore)) patches.push({ file, patch });
  }
  if (patches.length === 0) return;

  // small patches first, so that a large one doesn't hide the others
  patches.sort((a, b) => a.patch.length - b.patch.length);
  let room = maxPatches;
  let shown = '';
  let cut = '';
  let more = 0;
  for (const { file, patch } of patches) {
    room -= patch.length;
    if (room >= 0) shown += patch;
    else if (cut.length < maxCut) cut += `- ${file}\n`;
    else more++;
  }

  const log = await git('log', '--no-merges', '--format=- %B', `${base}..${head}`);
  let out = '';
  if (log) out += `## Commits\n\n${log.replace(/\n{2,}/g, '\n').slice(0, maxLog)}\n`;
  if (shown) out += `## Diff\n\n${shown}\n`;
  if (cut)
    out += `These files changed too, read them with \`git diff ${base} ${to} -- <file>\`:\n\n${cut}`;
  if (more) out += `- ${more} more, see \`git diff --name-only ${base} ${to}\`\n`;
  return out;
}
