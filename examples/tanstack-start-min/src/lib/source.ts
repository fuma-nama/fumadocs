import { loader } from 'fumadocs-core/source';
import { defineDocs } from 'fumadocs-mdx/macro';

const docs = defineDocs({
  dir: 'content/docs',
});

export const docsClient = docs.client();

export const source = loader({
  source: docs.toFumadocsSource(),
  baseUrl: '/docs',
});
