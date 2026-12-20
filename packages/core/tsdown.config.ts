import { defineConfig } from 'tsdown';

export default defineConfig({
  dts: {
    sourcemap: false,
  },
  fixedExtension: false,
  target: 'es2023',
  format: 'esm',
  entry: [
    'src/{toc,link,breadcrumb,dynamic-link}.tsx',
    'src/page-tree/index.ts',
    'src/{server,mcp}.ts',
    'src/server.browser.ts',
    'src/server.react-server.ts',
    'src/{negotiation,content}/*',
    'src/content/md/*.ts',
    'src/content/mdx/preset-*.ts',
    'src/source/{index,llms,dynamic,schema}.ts',
    'src/source/client/*.{ts,tsx}',
    'src/source/plugins/{lucide-icons,status-badges}.{ts,tsx}',
    'src/search/{index,client,server,algolia,orama-cloud,orama-cloud-legacy,mixedbread,flexsearch,meilisearch}.ts',
    'src/search/client/*.ts',
    'src/utils/use-on-change.ts',
    'src/utils/use-media-query.ts',
    'src/utils/hast-to-jsx.ts',
    'src/i18n/*.ts',
    'src/highlight/{index,highlights,shiki}.ts',
    'src/mdx-plugins/{index,codeblock-utils}.ts',
    'src/mdx-plugins/remark-*.ts',
    'src/mdx-plugins/rehype-*.ts',
    'src/mdx-plugins/{stringifier,transformer-icon}.ts',
    'src/framework/*',
  ],
  deps: {
    onlyBundle: ['path-to-regexp', 'npm-to-yarn', '@shikijs/transformers'],
  },
  exports: {
    exclude: ['server.react-server'],
    customExports: {
      './server': {
        'react-server': './dist/server.react-server.js',
        // server runtimes that also match `browser` (Cloudflare Workers, Vercel Edge) need the real build
        workerd: './dist/server.js',
        'edge-light': './dist/server.js',
        browser: './dist/server.browser.js',
        import: './dist/server.js',
      },
      './source/*': {
        types: './dist/source/plugins/*.d.ts',
        import: './dist/source/plugins/*.js',
      },
    },
  },
});
