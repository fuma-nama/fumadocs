import { getCollection } from 'astro:content';
import { llms, loader } from 'fumadocs-core/source';
import { toFumadocsSource } from '@fumadocs/astro/source';
import { docsRoute } from './shared';

export const source = loader(
  toFumadocsSource(await getCollection('docs'), await getCollection('meta')),
  {
    baseUrl: docsRoute,
  },
);

export const docsLlms = llms(source, {
  renderPage: async (page) => `# ${page.data.title} (${page.url})

${await page.data.getText('processed')}`,
});
