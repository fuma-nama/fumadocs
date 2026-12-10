import path from 'node:path';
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
    instance = toWebpack(
      createMdxLoader(
        getConfigLoader(options),
        // Turbopack compiles a file once per layer, in any of its loader processes
        options.type === 'turbopack' ? path.join(options.outDir, 'cache') : undefined,
      ),
    );
  }

  void instance.call(this, source, callback);
};

export default loader;
