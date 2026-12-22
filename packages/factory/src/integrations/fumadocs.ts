import type { FactoryPlugin } from '../config';
import { check } from '../prompt';
import { upgrade } from './upgrade';

export const plugin: FactoryPlugin = {
  updates: upgrade,
  instructions:
    '`source` of `./factory.config`, if it has one, is the output of Fumadocs `loader()`.',
};

/** for the files that `fumadocs feature factory` wrote */
export const setup = `Make \`${check}\` pass. It loads \`factory.config.ts\` with Vite, and \`factory.vite.ts\` next to it is the Vite config for that.
   - \`source\` is the output of Fumadocs \`loader()\`, a function that returns it, or an array of them when the site has more content, like a blog.
   - If it fails, read how the site itself is built, and give \`factory.vite.ts\` what its content needs: the plugin of the content source, the own plugins and aliases of the project. Don't add the plugins of the framework.
   - Change only these two files for it, not the site. If a package of the framework has to be replaced, use an alias. Next.js has \`server-only\` at \`next/dist/compiled/server-only/empty.js\`.`;
