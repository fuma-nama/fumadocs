import type { NextConfig } from 'next';
import type { Configuration } from 'webpack';
import type { WebpackLoaderOptions } from '@/webpack';
import type {
  TurbopackLoaderOptions,
  TurbopackOptions,
  TurbopackRuleConfigItem,
} from 'next/dist/server/config-shared';
import type { Server } from 'node:http';
import * as path from 'node:path';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { _Defaults, type CoreOptions } from '@/core';
import { mdxLoaderGlob, metaLoaderFileGlob, metaLoaderQueryGlob } from '@/loaders';
import { getEvaluatorOptions } from '@/next/evaluate';
import { runsAddress, serveRuns } from '@/next/runs';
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

const lockfiles = ['pnpm-lock.yaml', 'package-lock.json', 'yarn.lock', 'bun.lock', 'bun.lockb'];

/** the hash of the lockfile of the project, the nearest one from `dir` */
function hashLockfile(dir: string): string | undefined {
  for (const name of lockfiles) {
    try {
      return createHash('sha1')
        .update(readFileSync(path.join(dir, name)))
        .digest('hex');
    } catch {
      // not here
    }
  }

  const parent = path.dirname(dir);
  if (parent !== dir) return hashLockfile(parent);
}

/** of this process, Next.js can load its config more than once */
let runs: Server | undefined;

export function createMDX(options: CreateMDXOptions = {}) {
  const isDev = process.env.NODE_ENV === 'development';
  const macro = resolveMacroOptions(options.macro);
  const packages = hashLockfile(process.cwd());

  // for the loader processes of Turbopack
  runs ??= serveRuns(runsAddress(process.pid));

  return (nextConfig: NextConfig = {}): NextConfig => {
    const onLoaderOptions = (type: WebpackLoaderOptions['type']): WebpackLoaderOptions => ({
      ...getEvaluatorOptions(nextConfig),
      type,
      configPath: path.resolve(options.configPath ?? _Defaults.configPath),
      outDir: path.resolve(options.outDir ?? _Defaults.outDir),
      isDev,
      macro: macro !== undefined,
      // Turbopack keeps the output of loaders between builds, the packages that made it are not inputs it sees
      ...(packages && { packages }),
    });
    const turbopackLoaderOptions = onLoaderOptions('turbopack');

    const use = (name: 'macro' | 'mdx' | 'meta') => [
      {
        loader: `fumadocs-mdx/webpack/${name}`,
        options: turbopackLoaderOptions as unknown as TurbopackLoaderOptions,
      },
    ];
    // TODO: output json directly when Turbopack supports output format other than JavaScript.
    const meta: TurbopackRuleConfigItem = {
      condition: { query: metaLoaderQueryGlob },
      loaders: use('meta'),
      as: '*.js',
    };
    const rules: TurbopackOptions['rules'] = {
      ...(macro
        ? Object.fromEntries(
            macro.include.map((pattern) => [
              pattern,
              {
                // `foreign` is code in node_modules, which the macro never runs on
                condition: {
                  all: [{ not: 'foreign' }, { content: /['"]fumadocs-mdx\/macro['"]/ }],
                },
                loaders: use('macro'),
              } satisfies TurbopackRuleConfigItem,
            ]),
          )
        : undefined),
      '*.{md,mdx}': { loaders: use('mdx'), as: '*.js' },
      '*.json': meta,
      '*.yaml': meta,
      '*.{js,ts,jsx,tsx}': {
        ...meta,
        condition: {
          all: [
            { query: metaLoaderQueryGlob },
            { path: metaLoaderFileGlob },
            // the JSON and YAML files above, as `*.js` after their loader
            { not: { path: /\.(json|yaml)\.js$/ } },
          ],
        },
      },
    };

    const turbopack: TurbopackOptions = {
      ...nextConfig.turbopack,
      // Turbopack's cache keys the output of a loader by the position of its rule: when a rule moves, every cached
      // file runs once through the loader that took its place. Ours come first, where the rules of the config and
      // of other plugins can't move them, and again last to override.
      rules: { ...rules, ...nextConfig.turbopack?.rules, ...rules },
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
