import type { MDXPresetOptions } from '@/config/preset';
import type { PluginOption } from '@/core';
import type { SatteriPresetOptions } from '@fumadocs/satteri/preset';
import type { SatteriOptionsInput } from '@/loaders/mdx/build-satteri';

export interface GlobalConfig {
  plugins?: PluginOption[];

  /**
   * The compiler for files compiled without a collection (e.g. `page.mdx` routes).
   *
   * Collections choose their own compiler via the collection-level `compiler` option.
   *
   * @defaultValue 'mdx'
   */
  compiler?: 'mdx' | 'satteri';

  /**
   * Configure global MDX options, used by `doc` collections with the default MDX compiler.
   */
  mdxOptions?: MDXPresetOptions | (() => Promise<MDXPresetOptions>);

  /**
   * Configure global Sätteri options, used by `doc` collections with `compiler: "satteri"`.
   */
  satteriOptions?: SatteriOptionsInput;

  experimentalBuildCache?: string;
}

export type { SatteriPresetOptions };

export function defineConfig(config: GlobalConfig = {}): GlobalConfig {
  return config;
}
