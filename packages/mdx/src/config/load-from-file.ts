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

/** the exports of the config file, `undefined` when it doesn't exist */
export async function readConfigFile(core: Core): Promise<Record<string, unknown> | undefined> {
  const exists = await fs.access(core.configPath).then(
    () => true,
    () => false,
  );
  if (exists) return (await core.evaluate(core.configPath)).exports;
}

export async function loadConfig(core: Core): Promise<LoadConfigResult> {
  const exports = await readConfigFile(core);
  return { config: buildConfig(exports ?? {}, core.root), fromFile: exports !== undefined };
}
