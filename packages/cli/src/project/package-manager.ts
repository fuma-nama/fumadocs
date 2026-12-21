import { existsSync } from 'node:fs';
import path from 'node:path';
import type { Agent, DetectResult } from 'package-manager-detector';
import { DEFAULT_STRATEGIES, detect } from 'package-manager-detector/detect';
import type { Project } from './index';

export interface DetectedPackageManager extends DetectResult {
  pnp: boolean;
}

export async function detectPackageManager(
  cwd: string,
): Promise<DetectedPackageManager | undefined> {
  let root = cwd;
  let pnp = false;
  const pm = await detect({
    cwd,
    strategies: [
      ({ directory, stop }) => {
        root = directory;
        pnp = existsSync(path.join(root, '.pnp.cjs')) || existsSync(path.join(root, '.pnp.js'));
        if (pnp || existsSync(path.join(root, '.git'))) stop();
      },
      ...DEFAULT_STRATEGIES,
    ],
  });
  if (!pm) return pnp ? { name: 'yarn', agent: 'yarn@berry', pnp } : undefined;
  // A bare yarn.lock reports Classic even in a Berry workspace without a version pin.
  if (pm.agent === 'yarn' && !pm.version && existsSync(path.join(root, '.yarnrc.yml')))
    pm.agent = 'yarn@berry';
  return { ...pm, pnp };
}

export function getAgent({ packageManager, detectedPackageManager }: Project): Agent {
  // create-fumadocs-app can select a different manager before the first install.
  return detectedPackageManager?.name === packageManager
    ? detectedPackageManager.agent
    : packageManager;
}
