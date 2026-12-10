import fs from 'node:fs/promises';
import type { GlobalConfig } from '@/config/define';
import type { Core, EvaluateOptions } from '@/core';

/** the exports of the config file, `undefined` when it doesn't exist */
export async function readConfigFile(
  core: Core,
  options?: EvaluateOptions,
): Promise<Record<string, unknown> | undefined> {
  const exists = await fs.access(core.configPath).then(
    () => true,
    () => false,
  );
  if (exists) return core.evaluate(core.configPath, options);
}

/** the config in the exports of a config file, its default export */
export function buildConfig(exports: Record<string, unknown>): GlobalConfig {
  return (exports.default ?? {}) as GlobalConfig;
}

export async function loadConfig(core: Core, options?: EvaluateOptions): Promise<GlobalConfig> {
  return buildConfig((await readConfigFile(core, options)) ?? {});
}
