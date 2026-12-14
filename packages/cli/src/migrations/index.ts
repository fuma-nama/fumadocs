import fs from 'node:fs/promises';
import path from 'node:path';
import type { Project } from '@/project';
import { parseSourceFile } from '@/codemod';
import fumadocsMdx16 from './fumadocs-mdx-16';

export interface Migration {
  /** the package whose major version brings the migration */
  package: string;
  major: number;
  /** the migration guide, notes link to its sections */
  guide: string;
  /** @returns new content of files relative to the project */
  apply: (context: MigrationContext) => Promise<Map<string, string>>;
}

export interface MigrationContext {
  // without a framework: Fumadocs MDX runs in Node, Bun and Vite apps too
  project: Pick<Project, 'cwd' | 'packageJson'>;
  /** leave a step to the user in `file`, packages to add included: migrations never run the package manager */
  note: (note: MigrationNote, file: string) => void;
}

export interface MigrationNote {
  /** heading anchor in the guide */
  section: string;
  text: string;
}

/** in version order */
export const migrations: Migration[] = [fumadocsMdx16];

/**
 * Apply a migration to the project, and write its files
 *
 * @returns the changed files, and the steps left to the user with links to the guide
 */
export async function runMigration(migration: Migration, cwd = process.cwd()) {
  const packageJson = JSON.parse(await fs.readFile(path.join(cwd, 'package.json'), 'utf-8'));
  const found = new Map<MigrationNote, Set<string>>();
  let files: Map<string, string>;
  try {
    files = await migration.apply({
      project: { cwd, packageJson },
      note(note, file) {
        const list = found.get(note);
        if (list) list.add(file);
        else found.set(note, new Set([file]));
      },
    });
    // fail before writing anything when an edit breaks the code
    for (const [file, content] of files)
      if (/\.[cm]?[jt]sx?$/.test(file)) parseSourceFile(file, content);
  } catch (e) {
    throw new Error(
      `Migration to ${migration.package} ${migration.major} failed, its files are unchanged: ${e instanceof Error ? e.message : e}`,
      { cause: e },
    );
  }

  for (const [file, content] of files) await fs.writeFile(path.join(cwd, file), content);
  const notes: string[] = [];
  for (const [note, list] of found)
    notes.push(
      `In ${Array.from(list, (file) => `\`${file}\``).join(', ')}: ${note.text}\n${migration.guide}#${note.section}`,
    );
  return { files, notes };
}
