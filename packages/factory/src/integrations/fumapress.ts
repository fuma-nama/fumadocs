import { check } from '../prompt';

export const setup = `Create \`factory.config.ts\` next to \`press.config\`, unless it's there, and make \`${check}\` pass. It loads the config with Vite, and \`factory.vite.ts\` next to it is the Vite config for that.

   \`\`\`ts
   import { pressSource } from 'fumapress/factory'; // '@fumapress/astro/factory' on Astro
   import press from './press.config';

   export default {
     source: pressSource(press),
     // relative to the root of the repository
     include: ['content', 'public'],
     ignore: [],
     checks: [],
   };
   \`\`\`

   - \`factory.vite.ts\` is \`export { default } from './vite.config';\`. On Astro it is this instead:

     \`\`\`ts
     import { sync } from 'astro';
     import { getViteConfig } from 'astro/config';

     const astro = { cacheDir: './.astro', logLevel: 'silent' } as const;
     // loads the content collections, they are empty without it
     await sync(astro);
     export default getViteConfig({}, astro);
     \`\`\`
   - If the installed version of Fumapress has no \`factory\` entry, leave out \`source\` and \`factory.vite.ts\`.
   - Change only these two files for it, not the site, and add no package.`;
