import type { FactoryPlugin } from '../config';
import { check } from '../prompt';
import { upgrade } from './upgrade';

export const plugin: FactoryPlugin = {
  name: 'fumadocs',
  jobs: {
    upgrade: { every: 7 * 24 * 60 * 60 * 1000, task: ({ signal }) => upgrade(signal) },
  },
  instructions:
    '`source` of `./factory.config`, if it has one, is the output of Fumadocs `loader()`.',
};

/** for the files that `fumadocs feature factory` wrote */
export const setup = `Make \`${check}\` pass. It loads \`factory.config.ts\` with Vite, and \`factory.vite.ts\` next to it is the Vite config for that.
   - \`source\` is the output of Fumadocs \`loader()\`, a function that returns it, or an array of them when the site has more content, like a blog.
   - If it fails, read how the site itself is built, and give \`factory.vite.ts\` what its content needs: the plugin of the content source, the own plugins and aliases of the project. Don't add the plugins of the framework.
   - Change only these two files for it, not the site. If a package of the framework has to be replaced, use an alias. Next.js has \`server-only\` at \`next/dist/compiled/server-only/empty.js\`.`;

/** for a site that the CLI created, with type tables, Twoslash and the `studio` home page, and without pages */
export const create = (
  site: string,
  introduction?: string,
  // the command that prints the setup guide
  agent = 'npx @fumadocs/cli@latest agent',
) => `Make the docs site of the product in this repository. \`${site}\` has a new docs site, and you write its pages. Type tables, Twoslash and the \`studio\` home page are set up in it. Make it a small site that the maintainers can publish today.

${introduction ? `The owner says: ${introduction}\n\n` : ''}It has to be ready in 10 minutes. A few pages that are right are better than many. More pages come later.

The time goes to what you do alone, and most of that to what you write. So hand the work out within two minutes, in few words. The others study their own part.

1. **Look around** in at most three calls that each read many files: the README, the list of files, the public API or the commands, and the guide \`cd ${site} && ${agent}\`. The site is created already, so its steps 3 and 4 are what is left. Don't settle details, and don't run the product yet. When it is a package on npm, add it to the site with \`pnpm add -Dw\`.
2. **Plan three to five pages** with that guide, more only cost time: a first page that gets a new user to a result, the tasks that most readers come for, and one reference. Each page has one task and fits on two or three screens. The reference only lists what readers look up while they work, not every export: generated tables where there is a type, and one short sentence for each method, command, flag or endpoint elsewhere. Create \`meta.json\`.
3. **Delegate all of it in one call**: one task for each page, and one for the look. A second call would wait for the first. Each task has at most 150 words:
   - the product in one sentence, the list of all pages, and which part is theirs
   - who reads it and what for, and which files and README parts to study
   - what to follow, read whole in one call: step 3 of \`cd ${site} && ${agent}\` and \`curl -sL https://fumadocs.dev/docs/markdown.md\` for a page, step 4 for the look
   - "You have 5 minutes. Nobody checks your part after you, so take out what you can't confirm. Don't start or build the site, don't open a browser, and don't test Fumadocs itself."

   The look is the name, the logo, the links, the color scheme, the layout of the docs and the landing page, \`src/components/home-page.tsx\` or \`components/home-page.tsx\`. Everyone has your limits already. Tell every writer that Twoslash is set up: the language of a TypeScript sample is \`ts twoslash\`, and the checks report the ones that don't compile. Tell the writer of the reference that type tables are set up too: \`<auto-type-table path="./types.ts" name="ButtonProps" />\`, with a \`types.ts\` next to the page that has \`export type { ButtonProps } from 'the-package'\`.
4. **Make the site agree with itself.** Read all pages, each \`meta.json\` and the \`home-page.tsx\` of the landing page in one call. Every page is listed in its \`meta.json\`. Correct what two of them say differently, and links to pages that don't exist.

Then finish, and leave the checks below to run after you. Say in your summary how to start the site.`;
