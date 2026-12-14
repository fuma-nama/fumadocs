import fs from 'node:fs/promises';
import { findPackageJSON } from 'node:module';
import path from 'node:path';
import { styleText } from 'node:util';
import { intro, log, note, outro } from '@clack/prompts';
import { migrations, runMigration } from '@/migrations';

/** the packages with codemods */
export const packages = Array.from(new Set(migrations.map((migration) => migration.package))).join(
  ', ',
);

export interface CodemodOptions {
  /** the version before the upgrade, like `15.2.0` or `^15.2.0` */
  from?: string;
  /** the version after the upgrade, the installed version by default */
  to?: string;
}

/**
 * Run the migrations of a package for each major version between `from` and `to`, after its package manager installed the new version
 */
export async function codemod(name: string, { from, to }: CodemodOptions) {
  if (from === undefined) throw new Error('option `--from <version>` is required.');
  const list = migrations.filter((migration) => migration.package === name);
  // update bots run it for every Fumadocs package they bump
  if (list.length === 0) {
    console.log(`No codemod of ${name}, the packages with codemods are ${packages}.`);
    return;
  }
  if (to === undefined) {
    const installed: { version: string } = JSON.parse(
      await fs.readFile(findPackageJSON(name, path.resolve('package.json'))!, 'utf-8'),
    );
    to = installed.version;
  }
  const crossed = list.filter(
    (migration) => major(from) < migration.major && migration.major <= major(to),
  );
  if (crossed.length === 0) {
    console.log(`No codemod of ${name} applies from ${from} to ${to}.`);
    return;
  }

  intro(styleText(['bgBlack', 'whiteBright'], `Codemod ${name} ${from} -> ${to}`));
  for (const migration of crossed) {
    const title = `${name} ${migration.major}`;
    log.step(`Migrating to ${title}`);
    // after the previous migration changed the project
    const { files, notes } = await runMigration(migration);
    for (const file of files.keys()) log.message(`updated ${file}`);
    if (files.size === 0) log.message('no file to change');
    if (notes.length > 0) note(notes.join('\n\n'), `Notes on ${title}`);
    log.info(`Migration guide: ${migration.guide}`);
  }
  outro(styleText(['bold', 'greenBright'], 'Done'));
}

/** the major version, like 16 of `16.1.0` or `^16.2.0` */
function major(version: string): number {
  const match = /^[\s^~>=v]*(\d+)/.exec(version);
  if (!match) throw new Error(`Invalid version: ${version}`);
  return Number(match[1]);
}
