import type { NextConfig } from 'next';
import type { Configuration } from 'webpack';
import type { WebpackLoaderOptions } from '@/webpack';
import type { MacroLoaderOptions } from '@/webpack/macro';
import type {
  TurbopackLoaderOptions,
  TurbopackOptions,
  TurbopackRuleConfigItem,
} from 'next/dist/server/config-shared';
import * as path from 'node:path';
import { rmSync } from 'node:fs';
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
    // Turbopack compiles a file once per layer, in any of its loader processes: they share the outputs of this build
    const sharedDir = path.resolve(nextConfig.distDir ?? '.next', 'fumadocs-mdx');
    const clear = () => rmSync(sharedDir, { recursive: true, force: true });
    clear();
    process.once('exit', clear);

    const onLoaderOptions = (type: WebpackLoaderOptions['type']): WebpackLoaderOptions => ({
      ...getEvaluatorOptions(nextConfig),
      type,
      configPath: path.resolve(options.configPath ?? _Defaults.configPath),
      outDir: path.resolve(options.outDir ?? _Defaults.outDir),
      isDev,
      macro: macro !== undefined,
    });
    const turbopackLoaderOptions = { ...onLoaderOptions('turbopack'), sharedDir };
    /** a collection compiles to its client for the browser, see the macro loader */
    const macroRule = (browser: boolean): TurbopackRuleConfigItem => ({
      condition: {
        all: [
          // `foreign` is code in node_modules, which the macro never runs on
          { not: 'foreign' },
          { content: /['"]fumadocs-mdx\/macro['"]/ },
          browser ? 'browser' : { not: 'browser' },
        ],
      },
      loaders: [
        {
          loader: 'fumadocs-mdx/webpack/macro',
          options: {
            ...turbopackLoaderOptions,
            browser,
          } satisfies MacroLoaderOptions as unknown as TurbopackLoaderOptions,
        },
      ],
    });

    const turbopack: TurbopackOptions = {
      ...nextConfig.turbopack,
      rules: {
        ...nextConfig.turbopack?.rules,
        ...(macro
          ? Object.fromEntries(
              macro.include.map((pattern) => [
                // Turbopack matches patterns with `/` against `./lib/source.ts`, not `lib/source.ts`
                pattern.replace(/^(?!\*\*|\.{1,2}\/)(?=.*\/)/, './'),
                [macroRule(true), macroRule(false)],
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
                options: {
                  ...loaderOptions,
                  browser: !options.isServer,
                } satisfies MacroLoaderOptions,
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
