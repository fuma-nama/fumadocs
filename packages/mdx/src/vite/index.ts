import { type Plugin, type UserConfig, mergeConfig, runnerImport } from 'vite';
import { createMdxLoader } from '@/loaders/mdx';
import { toVite } from '@/loaders/adapter';
import { type Core, type CoreOptions, createCore, type Evaluator } from '@/core';
import { createIntegratedConfigLoader } from '@/loaders/config';
import { createMetaLoader } from '@/loaders/meta';
import path from 'node:path';
import { buildConfig, readConfigFile } from '@/config/load-from-file';
import { mdxLoaderGlob, metaLoaderGlob } from '@/loaders';
import {
  createMacroMatcher,
  MacroModuleId,
  NodeModulesRegex,
  resolveMacroOptions,
  type MacroPluginOption,
} from '@/macro/options';
import type { GlobalConfig } from '@/config';
import type { PluginApi } from '@vitejs/plugin-rsc';

/**
 * run modules with Vite, without a config file: the `resolve` options of the app apply, with the paths of its tsconfig
 * on Vite 8
 */
function createViteEvaluator(root: string, resolve: UserConfig['resolve']): Evaluator {
  return async (entry, { transform, compiler } = {}) => {
    compiler?.addDependency(entry);
    const { module, dependencies } = await runnerImport<Record<string, unknown>>(entry, {
      root,
      resolve: { tsconfigPaths: true, ...resolve },
      plugins: transform && [
        {
          name: 'fumadocs-mdx:evaluate',
          transform: {
            order: 'pre',
            handler: (code, id) => transform(code, id.split('?', 2)[0]) ?? undefined,
          },
        },
      ],
    });
    // the modules that the runner ran, without the entry
    for (const file of dependencies) compiler?.addDependency(path.resolve(root, file));

    return module;
  };
}

export interface PluginOptions extends Pick<CoreOptions, 'configPath' | 'outDir' | 'plugins'> {
  /**
   * Configure the macro API (`fumadocs-mdx/macro`), or `false` to disable it.
   */
  macro?: MacroPluginOption;

  /**
   * Update Vite config to fix module resolution of Fumadocs
   *
   * @defaultValue true
   */
  updateViteConfig?: boolean;

  /** extra global options, will be shallow-merged if another global config is specified in the main config file. */
  globalOptions?: GlobalConfig;
}

export interface FumadocsMdxOptions extends PluginOptions {
  /** force a config module object instead of importing from config path. */
  forcedConfig?: Record<string, unknown> | Promise<Record<string, unknown>>;
}

export function fumadocsMdx(options?: FumadocsMdxOptions) {
  return mdx(options?.forcedConfig, options);
}

export default function mdx(
  forcedConfig?: Record<string, unknown> | Promise<Record<string, unknown>> | undefined,
  pluginOptions: PluginOptions = {},
): Plugin[] {
  const { updateViteConfig = true, globalOptions } = pluginOptions;
  let core: Core;
  /** the files the config was loaded from, none without a config file */
  let configFiles = new Set<string>();
  async function reload() {
    const files = new Set<string>();
    const loaded = forcedConfig
      ? await forcedConfig
      : await readConfigFile(core, { compiler: { addDependency: (file) => files.add(file) } });
    await core.init({ config: { ...buildConfig(loaded ?? {}), ...globalOptions } });
    configFiles = files;
  }
  let rsc: PluginApi | undefined;
  const metaPlugin: Plugin = {
    name: 'fumadocs-mdx:meta',
  };
  const mdxPlugin: Plugin = {
    name: 'fumadocs-mdx:mdx',
  };
  const macroPlugin: Plugin = {
    name: 'fumadocs-mdx:macro',
  };

  return [
    {
      name: 'fumadocs-mdx',
      async config(config, env) {
        const root = path.resolve(config.root ?? process.cwd());
        core = createCore({
          environment: 'vite',
          root,
          configPath: pluginOptions.configPath,
          outDir: pluginOptions.outDir,
          plugins: pluginOptions.plugins,
          evaluate: createViteEvaluator(root, config.resolve),
        });
        const macroOptions = resolveMacroOptions(pluginOptions.macro);
        if (macroOptions) {
          const { MacroCollector } = await import('@/macro/eval');

          core.macro = new MacroCollector({
            root,
            isDev: env.command === 'serve',
            evaluate: core.evaluate,
          });
        }

        await reload();

        const configLoader = createIntegratedConfigLoader(core);
        const mdxLoader = toVite(createMdxLoader(configLoader), () => ({
          // the scan build of Vite RSC replaces modules with their imports
          importsOnly: rsc?.manager.isScanBuild,
        }));
        const metaLoader = toVite(
          createMetaLoader({
            // vite has built-in plugin for JSON files
            json: 'json',
          }),
        );

        mdxPlugin.transform = {
          filter: { id: mdxLoaderGlob },
          order: 'pre',
          handler(code, id) {
            // Vite RSC will pass the compiled MDX file's client module with ID `virtual:vite-rsc/client-references/group/facade:xxx.mdx`.
            // The format of `value` becomes JavaScript, which will break the MDX compiler.
            // We have to ignore them.
            if (id.includes('virtual:vite-rsc')) return null;
            for (const file of configFiles) this.addWatchFile(file);
            return mdxLoader.transform.call(this, code, id);
          },
        };
        metaPlugin.transform = {
          filter: { id: metaLoaderGlob },
          order: 'pre',
          handler: metaLoader.transform,
        };

        if (macroOptions) {
          const matcher = createMacroMatcher(root, macroOptions);

          macroPlugin.transform = {
            order: 'pre',
            filter: {
              id: { exclude: NodeModulesRegex },
              code: MacroModuleId,
            },
            async handler(code, id) {
              const [file] = id.split('?', 2);
              if (!matcher(file)) return;
              const { transformMacroModule } = await import('@/macro/transform');
              const result = await transformMacroModule({
                code,
                file,
                root,
                target: 'vite',
                browser: this.environment.config.consumer === 'client',
              });
              if (!result) return;

              return {
                code: result.code,
                map: result.map as never,
              };
            },
          };
        }

        if ('_fumadocs_skipViteConfig' in config && config._fumadocs_skipViteConfig) return;
        if (!updateViteConfig) return;

        const { getConfig } = await import('@fumadocs/vite');
        return mergeConfig(await getConfig({ root, isBuild: env.command === 'build' }), {
          // the imports of compiled pages resolve from the app, for collections outside of it
          resolve: { dedupe: ['react', 'fumadocs-core'] },
        });
      },
      configEnvironment(name, config) {
        // Vite's dependency scan doesn't run our transforms, so a server environment that discovers dependencies
        // (like Cloudflare Workers) finds the imports they add on the first request, and re-optimizes mid-render
        const consumer = config.consumer ?? (name === 'client' ? 'client' : 'server');
        if (consumer !== 'server' || config.optimizeDeps?.noDiscovery !== false) return;

        // compiled pages import `fumadocs-core/server`, macro modules import the macro runtime and default schemas
        const include = ['fumadocs-core/server'];
        if (pluginOptions.macro !== false)
          include.push('fumadocs-mdx/runtime/macro', 'fumadocs-core/source/schema');
        return { optimizeDeps: { include } };
      },
      async configResolved(config) {
        if (config.command !== 'build') return;
        rsc = await import('@vitejs/plugin-rsc').then(
          (mod) => mod.getPluginApi(config),
          () => undefined,
        );
      },
      configureServer(server) {
        if (forcedConfig) return;

        // also handle `add`, the config file is optional and may be created later
        const onChange = (file: string) => {
          file = path.resolve(file);
          if (file !== core.configPath && !configFiles.has(file)) return;
          // the last config stays, the next change of these files loads it again
          reload().catch((error: Error) => server.config.logger.error(error.message, { error }));
        };

        server.watcher.on('change', onChange);
        server.watcher.on('add', onChange);
      },
    },
    macroPlugin,
    mdxPlugin,
    metaPlugin,
  ];
}
