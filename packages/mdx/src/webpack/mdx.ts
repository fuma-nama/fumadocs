import { findPackageJSON } from 'node:module';
import type { LoaderDefinitionFunction } from 'webpack';
import { createMdxLoader } from '@/loaders/mdx';
import { toWebpack, type WebpackLoader } from '@/loaders/adapter';
import { getConfigLoader, type WebpackLoaderOptions } from '@/webpack';

let instance: WebpackLoader | undefined;
/** Bundlers keep the output of a loader between builds, content compiles again when these packages are upgraded. */
const packages = [
  findPackageJSON(import.meta.url),
  findPackageJSON('fumadocs-core', import.meta.url),
];

const loader: LoaderDefinitionFunction<WebpackLoaderOptions> = function loader(source) {
  const callback = this.async();
  const options = this.getOptions();
  this.cacheable(true);
  this.addDependency(options.configPath);
  for (const file of packages) if (file) this.addDependency(file);

  if (!instance) {
    instance = toWebpack(createMdxLoader(getConfigLoader(options)));
  }

  void instance.call(this, source, callback);
};

export default loader;
