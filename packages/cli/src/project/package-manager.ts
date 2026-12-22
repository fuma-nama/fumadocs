import { existsSync } from 'node:fs';
import path from 'node:path';
import type { Agent, DetectResult, DetectStrategyFn } from 'package-manager-detector';
import { detect } from 'package-manager-detector/detect';
import type { Project } from './index';

export interface DetectedPackageManager extends DetectResult {
  /** installs without `node_modules` */
  pnp: boolean;
}

/** the package manager of the lockfile that `cwd` is installed by, or else of its `package.json` */
export async function detectPackageManager(
  cwd: string,
): Promise<DetectedPackageManager | undefined> {
  let root = cwd;
  const enter: DetectStrategyFn = ({ directory, stop }) => {
    root = directory;
    if (existsSync(path.join(root, '.git'))) stop();
    return null;
  };
  const pm =
    // a package of a workspace can name a package manager, but is installed at the lockfile
    (await detect({ cwd, strategies: [enter, 'lockfile'] })) ?? (await detect({ cwd }));
  if (!pm) return;
  // `yarn.lock` alone reads like Yarn 1
  if (pm.agent === 'yarn' && !pm.version && existsSync(path.join(root, '.yarnrc.yml')))
    pm.agent = 'yarn@berry';
  return { ...pm, pnp: existsSync(path.join(root, '.pnp.cjs')) };
}

export function getAgent({ packageManager, detectedPackageManager }: Project): Agent {
  // create-fumadocs-app can select a different manager before the first install.
  return detectedPackageManager?.name === packageManager
    ? detectedPackageManager.agent
    : packageManager;
}
