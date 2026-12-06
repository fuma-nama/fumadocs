import fs from 'node:fs/promises';
import type { GlobalConfig } from '@/config/define';
import type { Core } from '@/core';

/** the exports of the config file, `undefined` when it doesn't exist */
export async function readConfigFile(core: Core): Promise<Record<string, unknown> | undefined> {
  const exists = await fs.access(core.configPath).then(
    () => true,
    () => false,
  );
  if (exists) return (await core.evaluate(core.configPath)).exports;
}

/** the config in the exports of a config file, its default export */
export function buildConfig(exports: Record<string, unknown>): GlobalConfig {
  return (exports.default ?? {}) as GlobalConfig;
}

export async function loadConfig(core: Core): Promise<GlobalConfig> {
  return buildConfig((await readConfigFile(core)) ?? {});
}
