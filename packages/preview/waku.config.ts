import { defineConfig } from 'waku/config';
import tailwindcss from '@tailwindcss/vite';
import { getConfig } from '@fumadocs/vite';

const shikiData = /^@shikijs\/(?:langs|themes)\//;

export default defineConfig({
  distDir: 'dist/waku',
  vite: {
    resolve: {
      tsconfigPaths: true,
      // workspace packages may link another instance of `waku`, the bundle must hold only one
      dedupe: ['waku'],
    },
    // dependencies are installed once: the server imports them from `node_modules`, and the
    // client fetches Shiki's grammars and themes from `/_shiki` (see `waku.server.tsx`)
    build: {
      rolldownOptions: { external: shikiData },
    },
    environments: {
      client: {
        build: {
          rolldownOptions: {
            output: { paths: (id) => `/_shiki/${id.slice('@shikijs/'.length)}.mjs` },
          },
        },
      },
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
