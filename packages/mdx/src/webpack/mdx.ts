import type { LoaderDefinitionFunction } from 'webpack';
import { toWebpack, type WebpackLoader } from '@/loaders/adapter';
import { getMdxLoader, type WebpackLoaderOptions } from '@/webpack';

let instance: WebpackLoader | undefined;

const loader: LoaderDefinitionFunction<WebpackLoaderOptions> = function loader(source) {
  const callback = this.async();
  const options = this.getOptions();
  this.cacheable(true);
  this.addDependency(options.configPath);

  if (!instance) {
    instance = toWebpack(getMdxLoader(options));
  }

  void instance.call(this, source, callback);
};

export default loader;
