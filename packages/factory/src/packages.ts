import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import { findPackageJSON } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { resolveCommand } from 'package-manager-detector/commands';
import { LOCKS } from 'package-manager-detector/constants';
import { detect } from 'package-manager-detector/detect';
import { gt, lt, lte } from 'semver';
import { openGit } from './git';
import { bash } from './tools';

export const lockfiles = Object.keys(LOCKS).map((file) => `**/${file}`);
/** the files that an installation of packages changes */
export const manifests = ['**/package.json', '**/.yarnrc.yml', ...lockfiles];

const lockNames = (Object.keys(LOCKS) as (keyof typeof LOCKS)[]).filter(
  (file) => !file.endsWith('-workspace.yaml'),
);

/** the folder and lockfile, from `cwd` up to the repository root */
async function lockDir(): Promise<{ cwd: string; lock: keyof typeof LOCKS } | undefined> {
  const root = await openGit()
    .then((git) => git.root)
    .catch(() => path.parse(process.cwd()).root);
  for (let dir = await fs.realpath('.'); ; dir = path.dirname(dir)) {
    for (const lock of lockNames) if (existsSync(path.join(dir, lock))) return { cwd: dir, lock };
    if (dir === root || path.dirname(dir) === dir) return;
  }
}

/** installs the packages of the lockfile */
export async function install(signal: AbortSignal): Promise<void> {
  const found = await lockDir();
  if (!found) throw new Error('found no package manager, commit the lockfile of the site');
  const { cwd, lock } = found;
  const explicit = await detect({
    cwd,
    stopDir: cwd,
    strategies: ['packageManager-field', 'devEngines-field'],
  });
  const base = explicit?.agent ?? LOCKS[lock];
  // `detect()` reports Yarn 1 when `.yarnrc.yml` is present without `packageManager`
  const agent = base === 'yarn' && existsSync(path.join(cwd, '.yarnrc.yml')) ? 'yarn@berry' : base;
  const { command, args } = resolveCommand(agent, 'frozen', [])!;
  await run([command, ...args].join(' '), cwd, signal);
}

export function build(command: string, signal: AbortSignal): Promise<void> {
  return run(command, '.', signal);
}

async function run(line: string, cwd: string, signal: AbortSignal) {
  const { failure, output } = await bash(line, { cwd, signal });
  if (failure) throw new Error(`\`${line}\` failed: ${failure}\n${output}`);
}

interface InstalledPackage {
  /** in `package.json`, can be an alias */
  name: string;
  package: string;
  from: string;
}

interface PackageUpdate extends InstalledPackage {
  to: string;
}

/**
 * Finds new versions of the Fumadocs packages of the site. The agent installs them, it knows the package manager of the project and how it writes versions.
 *
 * @returns what to do, `undefined` when nothing is newer
 */
export async function upgrade(signal: AbortSignal): Promise<string | undefined> {
  const checked = await Promise.all(
    (await installed()).map(async (update) => {
      const url = `https://registry.npmjs.org/${update.package}/latest`;
      const res = await fetch(url, { signal });
      // a package of the project can have such a name too
      if (res.status === 404) return;
      if (!res.ok) throw new Error(`can't read ${url}: ${res.status}`);
      const { version: to } = (await res.json()) as { version: string };
      return lt(update.from, to) ? { ...update, to } : undefined;
    }),
  );
  const updates: PackageUpdate[] = [];
  for (const update of checked) if (update) updates.push(update);
  if (updates.length === 0) return;

  let request = 'Upgrade the Fumadocs packages of the docs site:\n\n';
  for (const { name, from, to } of updates) request += `- ${name}: ${from} to ${to}\n`;
  request += `
1. Update them with the package manager of the project, and keep how it writes versions, like ranges, aliases and catalogs. The lockfile is part of the change. If the package manager refuses a version because it's too new, take the newest one that it accepts.
2. Migrate the site with the release notes below. Find the code that uses what the releases removed, renamed or deprecated, and change only that. \`node_modules\` has the types of the new versions. Pages of the docs change only where their syntax or components changed.

In the summary, name what you migrated, what a person has to check, and the new features that fit this site, without adding them.

## Release notes

${await releaseNotes(updates, signal)}`;
  return request;
}

async function releaseNotes(updates: PackageUpdate[], signal: AbortSignal): Promise<string> {
  // packages that are released together share notes
  const notes = new Set<string>();
  // the newest ones of each package, they come first
  const limit = 120_000 / updates.length;
  let cut = false;
  const texts = await Promise.all(
    updates.map(async ({ package: name }) => {
      const url = `https://raw.githubusercontent.com/fuma-nama/fumadocs/main/packages/${name.replace(/^@?fumadocs[-/]/, '')}/CHANGELOG.md`;
      const res = await fetch(url, { signal });
      if (res.status === 404) return;
      if (!res.ok) throw new Error(`can't read ${url}: ${res.status}`);
      return res.text();
    }),
  );
  for (let i = 0; i < updates.length; i++) {
    const text = texts[i];
    if (!text) continue;
    const { from, to } = updates[i];
    let size = 0;
    for (const release of text.split(/^## (?=\S+@\d)/m)) {
      const version = /^\S+@(\S+)/.exec(release)?.[1];
      if (!version || lte(version, from) || gt(version, to)) continue;
      for (const note of release.split(/^(?=### )/m).slice(1)) {
        size += note.length;
        if (size > limit) cut = true;
        else notes.add(note.trim());
      }
    }
  }
  if (cut)
    notes.add(
      '(the oldest notes are left out, see https://github.com/fuma-nama/fumadocs/releases)',
    );
  return [...notes].join('\n\n');
}

async function readPackage(file: string) {
  return JSON.parse(await fs.readFile(file, 'utf8')) as {
    name: string;
    version: string;
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
}

async function installed(): Promise<InstalledPackage[]> {
  const site = path.resolve('package.json');
  const { dependencies, devDependencies } = await readPackage(site);
  const out: InstalledPackage[] = [];
  for (const name in { ...dependencies, ...devDependencies }) {
    if (!/^(?:fumadocs-|@fumadocs\/)/.test(name)) continue;
    const file = findPackageJSON(name, pathToFileURL(site));
    if (!file)
      throw new Error(`\`${name}\` is not in \`node_modules\`, install the packages first`);
    const { name: real, version } = await readPackage(file);
    out.push({ name, package: real, from: version });
  }
  return out;
}
