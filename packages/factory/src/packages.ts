import { existsSync } from 'node:fs';
import path from 'node:path';
import { resolveCommand } from 'package-manager-detector/commands';
import { LOCKS } from 'package-manager-detector/constants';
import { detect } from 'package-manager-detector/detect';
import { openGit } from './git';
import { bash } from './tools';

export const lockfiles = Object.keys(LOCKS).map((file) => `**/${file}`);
/** the files that an installation of packages changes */
export const manifests = ['**/package.json', '**/.yarnrc.yml', ...lockfiles];

/** installs the packages of the lockfile, from the site up to the root of the repository */
export async function install(signal: AbortSignal): Promise<void> {
  const { root } = await openGit();
  for (let dir = path.relative(root, '.') || '.'; ; dir = path.dirname(dir)) {
    const cwd = path.join(root, dir);
    for (const [file, name] of Object.entries(LOCKS)) {
      // npm ignores the one of pnpm
      if (file.endsWith('-workspace.yaml') || !existsSync(path.join(cwd, file))) continue;
      const pm = await detect({
        cwd,
        stopDir: cwd,
        strategies: ['packageManager-field', 'devEngines-field'],
      });
      // Yarn 2+ takes the option of Yarn 1 too, and its lockfile doesn't always tell which one it is
      const { command, args } = resolveCommand(pm?.name ?? name, 'frozen', [])!;
      return run([command, ...args].join(' '), cwd, signal);
    }
    if (dir === '.') throw new Error('found no package manager, commit the lockfile of the site');
  }
}

export function build(command: string, signal: AbortSignal): Promise<void> {
  return run(command, '.', signal);
}

async function run(line: string, cwd: string, signal: AbortSignal) {
  const { failure, output } = await bash(line, { cwd, signal });
  if (failure) throw new Error(`\`${line}\` failed: ${failure}\n${output}`);
}
