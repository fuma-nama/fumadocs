import { check } from '../prompt';
import * as fumadocs from './fumadocs';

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

   - \`factory.vite.ts\` is \`export { default } from './vite.config';\`, and \`export { default } from '@fumadocs/astro/vite';\` on Astro.
   - If the installed version of Fumapress has no \`factory\` entry, leave out \`source\` and \`factory.vite.ts\`.
   - Change only these two files for it, not the site, and add no package.`;

/** for a site from `create-fumapress` that has what the one of Fumadocs has */
export const create = (
  site: string,
  introduction?: string,
) => `${fumadocs.create(site, introduction)}

The site uses Fumapress, which has no \`lib/shared.ts\`, \`lib/layout.shared.tsx\` or files for layouts and docs pages. Tell the author of the look what replaces them:

- \`press.config.tsx\` has the name in \`site.name\`, the repository in \`site.git\`, and the logo beside the name in \`nav: { title }\` of \`ui.layoutProps\`, next to \`links\`. \`ui.renderPage\` sets the layout of the docs: \`props.type === 'docs' ? props.renderDefault({ layout: 'notebook' }) : props.renderDefault()\`.
- \`head\` in it links the favicon: \`[{ tag: 'link', attrs: { rel: 'icon', href: '/favicon.svg' } }]\`.
- \`content/meta.json\` puts the pages of \`content/docs\` at the top of the sidebar, so keep it and order them in \`content/docs/meta.json\`.
- \`src/app.css\` imports the color scheme and \`src/styles/theme.css\`. The landing page is \`src/components/home-page.tsx\`.
- Sitemap, RSS and llms.txt exist already. All options are at https://press.fumadocs.dev/docs/configuration.md.`;
