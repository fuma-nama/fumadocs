import fs from 'node:fs/promises';
import type { GlobalConfig } from '@/config/define';
import type { Core, Evaluated } from '@/core';

/** the config file as its modules ran, `undefined` when it doesn't exist */
export async function readConfigFile(core: Core): Promise<Evaluated | undefined> {
  const exists = await fs.access(core.configPath).then(
    () => true,
    () => false,
  );
  if (exists) return core.evaluate(core.configPath);
}

/** the config in the exports of a config file, its default export */
export function buildConfig(exports: Record<string, unknown>): GlobalConfig {
  return (exports.default ?? {}) as GlobalConfig;
}

export async function loadConfig(core: Core): Promise<GlobalConfig> {
  return buildConfig((await readConfigFile(core))?.exports ?? {});
}
