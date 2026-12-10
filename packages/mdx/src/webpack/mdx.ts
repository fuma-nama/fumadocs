import type { LoaderDefinitionFunction } from 'webpack';
import { createMdxLoader } from '@/loaders/mdx';
import { toWebpack, type WebpackLoader } from '@/loaders/adapter';
import { getConfigLoader, type WebpackLoaderOptions } from '@/webpack';

let instance: WebpackLoader | undefined;

const loader: LoaderDefinitionFunction<WebpackLoaderOptions> = function loader(source) {
  const callback = this.async();
  const options = this.getOptions();
  this.cacheable(true);

  if (!instance) {
    instance = toWebpack(createMdxLoader(getConfigLoader(options), options.sharedDir));
  }

  void instance.call(this, source, callback);
};

export default loader;
