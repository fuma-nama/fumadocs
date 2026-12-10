import { loadConfig } from '@/config/load-from-file';
import { cached, type Core } from '@/core';
import type { CompilerOptions } from '@/loaders/mdx/build';

export interface ConfigLoader {
  /** the core with its config, `compiler` depends on the files the config was loaded from */
  getCore(compiler: CompilerOptions): Promise<Core>;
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
  const init = cached(mode === 'dev', (deps) => {
    // also when it doesn't exist, to load it once it's created
    deps.addDependency(core.configPath);
    return core.init({ config: loadConfig(core, { compiler: deps }) });
  });

  return {
    async getCore(compiler) {
      await init(compiler);
      return core;
    },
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
