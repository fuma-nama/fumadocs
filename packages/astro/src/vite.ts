import path from 'node:path';
import { sync } from 'astro';
import { getViteConfig } from 'astro/config';

const astro = { cacheDir: './.astro', logLevel: 'silent' } as const;
// loads the content collections, they are empty without it
await sync(astro);

// `sync` writes these for production, while Vite outside of a build looks for the ones of `astro dev`
const generated = path.resolve('.astro');

/** the Vite config of your Astro site, for tools that load its content without starting it, like Fumadocs Factory */
const config: ReturnType<typeof getViteConfig> = getViteConfig(
  {
    resolve: {
      alias: {
        'astro:content-module-imports': path.join(generated, 'content-modules.mjs'),
        'astro:asset-imports': path.join(generated, 'content-assets.mjs'),
      },
    },
  },
  astro,
);

export default config;
