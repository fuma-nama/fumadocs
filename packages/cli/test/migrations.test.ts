import { expect, test } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { type Migration, migrations, runMigration } from '@/migrations';

const fileName = ({ package: name, major }: Migration) =>
  `${name.replace(/^@/, '').replace('/', '-')}-${major}`;

// `tegami check-codemods` finds the codemod of a major release by its file name
test('each migration file is registered', async () => {
  const files = await fs.readdir(path.join(import.meta.dirname, '../src/migrations'));
  const registered = migrations.map((migration) => `${fileName(migration)}.ts`);
  expect(files.sort()).toEqual(['index.ts', ...registered].sort());
});

for (const migration of migrations) {
  const name = fileName(migration);

  // the input is a folder of projects as `==> <project>/<path> <==` sections, each with an empty `package.json` unless it has one
  test(name, async () => {
    const input = await fs.readFile(
      path.join(import.meta.dirname, `fixtures/${name}.txt`),
      'utf-8',
    );
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'fumadocs-cli-'));
    const projects = new Set<string>();
    const parts = input.split(/^==> (.+) <==\n/m);
    for (let i = 1; i < parts.length; i += 2) {
      const [project] = parts[i].split('/', 1);
      if (!projects.has(project)) {
        projects.add(project);
        await fs.mkdir(path.join(root, project));
        await fs.writeFile(path.join(root, project, 'package.json'), '{}');
      }
      const file = path.join(root, parts[i]);
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, parts[i + 1]);
    }

    let output = '';
    for (const project of projects) {
      const cwd = path.join(root, project);
      const { files, notes } = await runMigration(migration, cwd);
      for (const [file, content] of files) output += `==> ${project}/${file} <==\n${content}`;
      output += `==> ${project}/notes <==\n${notes.join('\n\n')}\n`;
      expect((await runMigration(migration, cwd)).files, `${project}: a second run`).toEqual(
        new Map(),
      );
    }
    await expect(output).toMatchFileSnapshot(`fixtures/${name}.output.txt`);
  });
}
