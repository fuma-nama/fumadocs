import fs from 'node:fs/promises';
import { findPackageJSON } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { gt, lt, lte, major } from 'semver';
import type { JobTask } from '../jobs';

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
 * Finds new versions of the Fumadocs and Fumapress packages of the site. The agent installs them, it knows the package manager of the project and how it writes versions.
 *
 * @returns what to do, `undefined` when nothing is newer
 */
export async function upgrade(signal: AbortSignal): Promise<JobTask | undefined> {
  const checked = await Promise.all(
    (await installed()).map(async (update) => {
      const res = await get(`https://registry.npmjs.org/${update.package}/latest`, signal);
      if (!res) return;
      const { version: to } = (await res.json()) as { version: string };
      return lt(update.from, to) ? { ...update, to } : undefined;
    }),
  );
  const updates: PackageUpdate[] = [];
  for (const update of checked) if (update) updates.push(update);
  if (updates.length === 0) return;

  let prompt = 'Upgrade the Fumadocs packages of the docs site:\n\n';
  for (const { name, from, to } of updates) prompt += `- ${name}: ${from} to ${to}\n`;
  prompt += `
1. Update them with the package manager of the project, and keep how it writes versions, like ranges, aliases and catalogs. The lockfile is part of the change. If the package manager refuses a version because it's too new, take the newest one that it accepts. The same goes for a version that another of the packages doesn't support yet. Then leave out the text below for versions that you didn't install.
2. Migrate the site with the text below. Find the code that uses what the releases removed, renamed or deprecated, and change only that, so the site looks and works like before. \`node_modules\` has the types of the new versions. Pages of the docs change only where their syntax or components changed.

In the summary, name what you migrated, what a person has to check, and the new features that fit this site, without adding them.

${await changesOf(updates, signal)}`;
  return { prompt };
}

const packagesOf = (repository: string) =>
  `https://raw.githubusercontent.com/fuma-nama/${repository}/main/packages`;

/** the pages of the guides for the new major versions of a package */
function guidesOf({ package: name, from, to }: PackageUpdate): string[] {
  if (name === 'fumadocs-mdx') return major(from) < major(to) ? ['mdx'] : [];
  const names: string[] = [];
  if (/^(fumadocs-(core|ui)|@fumadocs\/(base|radix)-ui)$/.test(name))
    for (let version = major(from) + 1; version <= major(to); version++) names.push(`v${version}`);
  return names;
}

/** the guides for the major versions, and the release notes of what they don't cover */
async function changesOf(updates: PackageUpdate[], signal: AbortSignal): Promise<string> {
  const names = new Set<string>();
  for (const update of updates) for (const name of guidesOf(update)) names.add(name);
  const guides = new Map<string, string>();
  if (names.size > 0)
    for (const name of ['', ...[...names].sort()]) {
      const guide = await get(`https://fumadocs.dev/docs/upgrade${name && `/${name}`}.md`, signal);
      // a new major version can have none yet
      if (guide) guides.set(name, await guide.text());
    }

  const rest: PackageUpdate[] = [];
  for (const update of updates) {
    const needed = guidesOf(update);
    if (needed.length === 0 || !needed.every((name) => guides.has(name))) rest.push(update);
  }
  const notes = rest.length > 0 ? await releaseNotes(rest, signal) : '';
  return [...guides.values(), notes && `# Release Notes\n\n${notes}`].join('\n');
}

/** `undefined` when nothing is there, a package of the project can have a name like those of Fumadocs */
async function get(url: string, signal: AbortSignal): Promise<Response | undefined> {
  const res = await fetch(url, { signal });
  if (res.ok) return res;
  if (res.status !== 404) throw new Error(`can't read ${url}: ${res.status}`);
}

async function releaseNotes(updates: PackageUpdate[], signal: AbortSignal): Promise<string> {
  // packages that are released together share notes
  const notes = new Set<string>();
  // the newest ones of each package, they come first
  const limit = 120_000 / updates.length;
  let cut = false;
  const texts = await Promise.all(
    updates.map(async ({ package: name }) => {
      const dir = name.replace(/^(?:@?fumadocs[-/]|@fumapress\/)/, '');
      const repository = name.includes('fumapress') ? 'fumapress' : 'fumadocs';
      const url = `${packagesOf(repository)}/${dir}/CHANGELOG.md`;
      return (await get(url, signal))?.text();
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
    if (!/^(?:fumadocs-|@fumadocs\/|fumapress$|@fumapress\/)/.test(name)) continue;
    const file = findPackageJSON(name, pathToFileURL(site));
    if (!file)
      throw new Error(`\`${name}\` is not in \`node_modules\`, install the packages first`);
    const { name: real, version } = await readPackage(file);
    out.push({ name, package: real, from: version });
  }
  return out;
}
