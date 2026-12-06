import { defineConfig } from 'waku/config';
import tailwindcss from '@tailwindcss/vite';
import { getConfig } from '@fumadocs/vite';

export default defineConfig({
  distDir: 'dist/waku',
  vite: {
    resolve: {
      tsconfigPaths: true,
      // workspace packages may link another instance of `waku`, the bundle must hold only one
      dedupe: ['waku'],
    },
    // the server imports `zod`, a dependency, from `node_modules` instead of bundling a copy
    environments: {
      rsc: { resolve: { external: ['zod'] } },
      ssr: { resolve: { external: ['zod'] } },
    },

    plugins: [
      tailwindcss(),
      {
        name: 'internal',
        config(_, env) {
          return getConfig({ root: process.cwd(), isBuild: env.command === 'build' });
        },
      },
    ],
  },
});
