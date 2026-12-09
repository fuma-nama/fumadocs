import type { NextConfig } from 'next';
import type { Configuration } from 'webpack';
import type { WebpackLoaderOptions } from '@/webpack';
import type {
  TurbopackLoaderOptions,
  TurbopackOptions,
  TurbopackRuleConfigItem,
} from 'next/dist/server/config-shared';
import * as path from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { _Defaults, type CoreOptions } from '@/core';
import { mdxLoaderGlob, metaLoaderFileGlob, metaLoaderQueryGlob } from '@/loaders';
import { getEvaluatorOptions } from '@/next/evaluate';
import { createMacroMatcher, resolveMacroOptions, type MacroPluginOption } from '@/macro/options';

export interface CreateMDXOptions extends Pick<CoreOptions, 'configPath' | 'outDir'> {
  /**
   * Configure the macro API (`fumadocs-mdx/macro`), or `false` to disable it.
   *
   * `macro.include` is a list of glob patterns.
   */
  macro?: MacroPluginOption;
}

const defaultPageExtensions = ['mdx', 'md', 'jsx', 'js', 'tsx', 'ts'];

export function createMDX(options: CreateMDXOptions = {}) {
  const isDev = process.env.NODE_ENV === 'development';
  const macro = resolveMacroOptions(options.macro);

  return (nextConfig: NextConfig = {}): NextConfig => {
    const onLoaderOptions = (type: WebpackLoaderOptions['type']): WebpackLoaderOptions => ({
      ...getEvaluatorOptions(nextConfig),
      type,
      configPath: path.resolve(options.configPath ?? _Defaults.configPath),
      outDir: path.resolve(options.outDir ?? _Defaults.outDir),
      isDev,
      macro: macro !== undefined,
    });
    const turbopackLoaderOptions = { ...onLoaderOptions('turbopack'), versions: packageVersions() };

    const turbopack: TurbopackOptions = {
      ...nextConfig.turbopack,
      rules: {
        ...nextConfig.turbopack?.rules,
        ...(macro
          ? Object.fromEntries(
              macro.include.map((pattern) => [
                pattern,
                {
                  // `foreign` is code in node_modules, which the macro never runs on
                  condition: {
                    all: [{ not: 'foreign' }, { content: /['"]fumadocs-mdx\/macro['"]/ }],
                  },
                  loaders: [
                    {
                      loader: 'fumadocs-mdx/webpack/macro',
                      options: turbopackLoaderOptions as unknown as TurbopackLoaderOptions,
                    },
                  ],
                } satisfies TurbopackRuleConfigItem,
              ]),
            )
          : undefined),
        '*.{md,mdx}': {
          loaders: [
            {
              loader: 'fumadocs-mdx/webpack/mdx',
              options: turbopackLoaderOptions as unknown as TurbopackLoaderOptions,
            },
          ],
          as: '*.js',
        },
        '*.json': {
          condition: {
            query: metaLoaderQueryGlob,
          },
          loaders: [
            {
              loader: 'fumadocs-mdx/webpack/meta',
              options: turbopackLoaderOptions as unknown as TurbopackLoaderOptions,
            },
          ],
          // TODO: output json directly when Turbopack supports output format other than JavaScript.
          as: '*.js',
        },
        '*.yaml': {
          condition: {
            query: metaLoaderQueryGlob,
          },
          loaders: [
            {
              loader: 'fumadocs-mdx/webpack/meta',
              options: turbopackLoaderOptions as unknown as TurbopackLoaderOptions,
            },
          ],
          as: '*.js',
        },
        '*.{js,ts,jsx,tsx}': {
          condition: {
            all: [
              { query: metaLoaderQueryGlob },
              { path: metaLoaderFileGlob },
              // the JSON and YAML files above, as `*.js` after their loader
              { not: { path: /\.(json|yaml)\.js$/ } },
            ],
          },
          loaders: [
            {
              loader: 'fumadocs-mdx/webpack/meta',
              options: turbopackLoaderOptions as unknown as TurbopackLoaderOptions,
            },
          ],
          as: '*.js',
        },
      },
    };

    return {
      ...nextConfig,
      turbopack,
      pageExtensions: nextConfig.pageExtensions ?? defaultPageExtensions,
      webpack: (config: Configuration, options) => {
        config.resolve ||= {};
        config.module ||= {};
        config.module.rules ||= [];
        const loaderOptions = onLoaderOptions('webpack');

        if (macro) {
          const matcher = createMacroMatcher(process.cwd(), macro);

          config.module.rules.push({
            test: matcher,
            enforce: 'pre',
            use: [
              {
                loader: 'fumadocs-mdx/webpack/macro',
                options: loaderOptions,
              },
            ],
          });
        }

        config.module.rules.push(
          {
            test: mdxLoaderGlob,
            use: [
              options.defaultLoaders.babel,
              {
                loader: 'fumadocs-mdx/webpack/mdx',
                options: loaderOptions,
              },
            ],
          },
          {
            test: metaLoaderFileGlob,
            resourceQuery: metaLoaderQueryGlob,
            enforce: 'pre',
            use: [
              {
                loader: 'fumadocs-mdx/webpack/meta',
                options: loaderOptions,
              },
            ],
          },
        );

        config.plugins ||= [];

        return nextConfig.webpack?.(config, options) ?? config;
      },
    };
  };
}

/**
 * The installed versions of the dependencies of the app, like Fumadocs and the plugins in `source.config.ts`.
 *
 * A workaround: Turbopack keeps the output of a loader after an upgrade of a package that made it, and compiles again
 * when the options of the loader change. https://github.com/vercel/next.js/pull/102355 is for the packages that a
 * loader imports, not for those of the config.
 */
function packageVersions(): string[] {
  const app = path.resolve('package.json');
  const read = (file: string) => JSON.parse(readFileSync(file, 'utf8'));
  const { resolve } = createRequire(app);

  try {
    const { dependencies, devDependencies } = read(app);
    return Object.keys({ ...dependencies, ...devDependencies }).map((name) => {
      const dir = resolve.paths(name)?.find((dir) => existsSync(path.join(dir, name)));
      return dir ? read(path.join(dir, name, 'package.json')).version : '';
    });
  } catch {
    return [];
  }
}
