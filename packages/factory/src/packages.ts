import fs from 'node:fs/promises';
import { findPackageJSON } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { AgentName } from 'package-manager-detector';
import { LOCKS } from 'package-manager-detector/constants';
import { detect } from 'package-manager-detector/detect';
import { gt, lt, lte } from 'semver';
import { bash } from './tools';

/** for versions of pnpm that don't read this variable, the workflow sets it */
const store = '${pnpm_config_store_dir:+--store-dir "$pnpm_config_store_dir"}';

/** Yarn refuses versions of the last day */
const npmCheckUpdates = 'npx --yes npm-check-updates -u --cooldown 1 "fumadocs-*" "@fumadocs/*"';

/** installations that can change the lockfile in CI, and the updates of https://fumadocs.dev/docs/upgrade */
const managers: Partial<Record<AgentName, { install: string; update: string }>> = {
  pnpm: {
    install: `pnpm install --no-frozen-lockfile ${store}`,
    update: `pnpm update --latest "fumadocs-*" "@fumadocs/*" ${store}`,
  },
  bun: {
    install: 'bun install',
    update: 'bun update --latest "fumadocs-*" "@fumadocs/*"',
  },
  yarn: {
    install: 'YARN_ENABLE_IMMUTABLE_INSTALLS=false yarn install',
    update: `${npmCheckUpdates} && YARN_ENABLE_IMMUTABLE_INSTALLS=false yarn install`,
  },
  npm: {
    install: 'npm install',
    update: `${npmCheckUpdates} && npm install`,
  },
  deno: {
    install: 'deno install',
    update: 'deno outdated --update --latest "fumadocs-*" "@fumadocs/*"',
  },
};

export const lockfiles = Object.keys(LOCKS).map((file) => `**/${file}`);
/** the files that an installation of packages changes */
export const manifests = ['**/package.json', ...lockfiles];

async function findManager() {
  const found = await detect();
  if (!found) throw new Error('found no package manager, commit the lockfile of the site');
  const manager = managers[found.name];
  if (!manager)
    throw new Error(
      `\`${found.name}\` can't update the packages here, only npm, pnpm, Yarn, Bun and Deno can. If the site uses one of them, name it in \`packageManager\` of \`package.json\`.`,
    );
  return manager;
}

async function exec(command: string, signal: AbortSignal): Promise<void> {
  const { failure, output } = await bash(command, { cwd: '.', signal });
  if (failure) throw new Error(`\`${command}\` failed: ${failure}\n${output}`);
}

export async function install(signal: AbortSignal): Promise<void> {
  const { install } = await findManager();
  await exec(install, signal);
}

interface PackageUpdate {
  name: string;
  from: string;
  to: string;
}

/**
 * Updates the Fumadocs packages of the site.
 *
 * @returns what is left to do for the agent, `undefined` when nothing is newer
 */
export async function upgrade(signal: AbortSignal): Promise<string | undefined> {
  const { update } = await findManager();
  const before = await installed();
  await exec(update, signal);
  const updates: PackageUpdate[] = [];
  for (const [name, to] of await installed()) {
    const from = before.get(name);
    if (from && lt(from, to)) updates.push({ name, from, to });
  }
  if (updates.length === 0) return;

  let request = 'The Fumadocs packages of the docs site are updated already:\n\n';
  for (const { name, from, to } of updates) request += `- ${name}: ${from} to ${to}\n`;
  request += `
Migrate the site with the release notes below. Find the code that uses what the releases removed, renamed or deprecated, and change only that. \`node_modules\` has the types of the new versions. Pages of the docs change only where their syntax or components changed. When nothing needs a migration, finish without edits.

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
  for (const { name, from, to } of updates) {
    let size = 0;
    const url = `https://raw.githubusercontent.com/fuma-nama/fumadocs/main/packages/${name.replace(/^@?fumadocs[-/]/, '')}/CHANGELOG.md`;
    const res = await fetch(url, { signal });
    if (res.status === 404) continue;
    if (!res.ok) throw new Error(`can't read ${url}: ${res.status}`);
    for (const release of (await res.text()).split(/^## (?=\S+@\d)/m)) {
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
    version: string;
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
}

async function installed(): Promise<Map<string, string>> {
  const site = path.resolve('package.json');
  const { dependencies, devDependencies } = await readPackage(site);
  const versions = new Map<string, string>();
  for (const name in { ...dependencies, ...devDependencies }) {
    if (!/^(?:fumadocs-|@fumadocs\/)/.test(name)) continue;
    const file = findPackageJSON(name, pathToFileURL(site));
    if (!file)
      throw new Error(`\`${name}\` is not in \`node_modules\`, install the packages first`);
    versions.set(name, (await readPackage(file)).version);
  }
  return versions;
}
