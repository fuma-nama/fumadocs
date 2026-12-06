import fs from 'node:fs/promises';
import type { LoadedConfig } from '@/config/build';
import { buildConfig } from '@/config/build';
import type { Core } from '@/core';

export interface LoadConfigResult {
  config: LoadedConfig;
  /**
   * whether the config was loaded from a config file, `false` when the file doesn't exist (e.g. macro-only projects)
   */
  fromFile: boolean;
}

export async function loadConfig(core: Core): Promise<LoadConfigResult> {
  const fromFile = await fs.access(core.configPath).then(
    () => true,
    () => false,
  );
  if (!fromFile) return { config: buildConfig({}, core.root), fromFile };

  const { exports } = await core.evaluate(core.configPath);
  return { config: buildConfig(exports, core.root), fromFile };
}
