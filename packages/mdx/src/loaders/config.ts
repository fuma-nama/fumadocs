import { buildConfig, readConfigFile } from '@/config/load-from-file';
import type { Core, Evaluated } from '@/core';
import { mtime, stamp } from '@/loaders/mdx/code';

export interface ConfigLoader {
  getCore(): Promise<Core>;
  /** the files that the config was loaded from, the output of a loader depends on them */
  getInputs?(): string[];
}

export function createStandaloneConfigLoader({
  core,
  mode,
}: {
  /**
   * core (not initialized)
   */
  core: Core;
  /**
   * In dev mode, the config is loaded again when a file it was loaded from changes.
   */
  mode: 'dev' | 'production';
}): ConfigLoader {
  let init: Promise<void> | undefined;
  /** with their modification times */
  let inputs: [string, number][] = [];

  async function load() {
    const started = Date.now();
    inputs = [[core.configPath, mtime(core.configPath)]];
    const file = await readConfigFile(core).catch((error: Partial<Evaluated> | undefined) => {
      // the files that ran before it failed, it is loaded again when one of them is fixed
      if (error?.inputs) inputs = stamp(error.inputs, started);
      throw error;
    });
    if (file) inputs = stamp(file.inputs, started);
    await core.init({ config: buildConfig(file?.exports ?? {}) });
  }

  return {
    async getCore() {
      if (!init || (mode === 'dev' && inputs.some(([file, time]) => mtime(file) !== time)))
        init = load();
      await init;
      return core;
    },
    getInputs: () => inputs.map(([file]) => file),
  };
}

/**
 * create config loader from initialized core
 */
export function createIntegratedConfigLoader(core: Core): ConfigLoader {
  return {
    async getCore() {
      return core;
    },
  };
}
