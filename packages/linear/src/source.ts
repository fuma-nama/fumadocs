import type { LinearClient, LinearDocument } from '@linear/sdk';
import type { RehypeCodeOptions } from 'fumadocs-core/mdx-plugins/rehype-code';
import type { StructuredData } from 'fumadocs-core/mdx-plugins/remark-structure';
import type { DynamicSource, MetaData, PageData, VirtualFile } from 'fumadocs-core/source';
import type { PluggableList } from 'unified';
import {
  createCompiler,
  type CompiledPage,
  type DocumentLink,
  type LinearPageLoaded,
} from './markdown';

export interface CreateLinearOptions {
  client: LinearClient;
  remarkPlugins?: PluggableList;
  rehypePlugins?: PluggableList;
  /** `false` to show code blocks without highlighting */
  rehypeCodeOptions?: RehypeCodeOptions | false;
  /**
   * the route of `createLinearFileHandler()`, pages load the files uploaded to Linear from it
   *
   * @defaultValue '/api/linear/file'
   */
  fileRoute?: string;
}

export interface LinearSourceOptions {
  /** the documents to publish, their pages are published with them */
  filter: LinearDocument.DocumentFilter;
  /** base directory for generated virtual file paths */
  baseDir?: string;
}

export interface LinearPageData extends PageData {
  title: string;
  /** the document, with its `content` as Markdown */
  linear: Pick<
    LinearDocument.Document,
    'id' | 'slugId' | 'title' | 'icon' | 'url' | 'createdAt' | 'updatedAt'
  > & { content: string };
  load: () => Promise<LinearPageLoaded>;
  structuredData: () => Promise<StructuredData>;
}

export interface LinearIntegration {
  client: LinearClient;
  fileRoute: string;
  dynamicSource: (
    options: LinearSourceOptions,
  ) => DynamicSource<{ pageData: LinearPageData; metaData: MetaData }>;
}

type DocumentNode = Pick<
  LinearDocument.Document,
  'id' | 'slugId' | 'title' | 'icon' | 'content' | 'url' | 'sortOrder' | 'subDocumentSortOrder'
> & {
  createdAt: string;
  updatedAt: string;
  parentDocument?: Pick<LinearDocument.Document, 'id'> | null;
};

interface DocumentsQuery {
  documents: {
    nodes: DocumentNode[];
    pageInfo: Pick<LinearDocument.PageInfo, 'hasNextPage' | 'endCursor'>;
  };
}

const documentsQuery = `query FumadocsDocuments($filter: DocumentFilter, $after: String) {
  documents(filter: $filter, after: $after, first: 100) {
    nodes { id slugId title icon content url createdAt updatedAt sortOrder subDocumentSortOrder parentDocument { id } }
    pageInfo { hasNextPage endCursor }
  }
}`;

// Linear nests pages up to five levels, the top level included
const maxDepth = 5;

const compilers = new WeakMap<PageData, () => Promise<CompiledPage>>();

export function isLinearPageData(data: PageData): data is LinearPageData {
  return compilers.has(data);
}

/** `load()` of a page, with its files served from `fileRoute` */
export function loadPage(data: PageData, fileRoute: string): Promise<LinearPageLoaded> | undefined {
  return compilers
    .get(data)?.()
    .then((page) => page(fileRoute));
}

export function createLinear({
  client,
  fileRoute = '/api/linear/file',
  ...options
}: CreateLinearOptions): LinearIntegration {
  const compile = createCompiler(options);

  async function fetchDocuments(filter: LinearDocument.DocumentFilter) {
    // the documents matching `filter`, and the pages under them
    const or: LinearDocument.DocumentFilter[] = [filter];
    for (let depth = 1; depth < maxDepth; depth++) or.push({ parentDocument: or[depth - 1] });

    const documents: DocumentNode[] = [];
    let after: string | undefined;
    do {
      const { data } = await client.client.rawRequest<
        DocumentsQuery,
        { filter: LinearDocument.DocumentFilter; after?: string }
      >(documentsQuery, { filter: { or }, after });
      if (!data) throw new Error('[@fumadocs/linear] Linear returned no documents');
      documents.push(...data.documents.nodes);
      const { hasNextPage, endCursor } = data.documents.pageInfo;
      after = hasNextPage ? (endCursor ?? undefined) : undefined;
    } while (after);
    return documents;
  }

  function toFiles(documents: DocumentNode[]) {
    type File = VirtualFile<{ pageData: LinearPageData; metaData: MetaData }>;
    const ids = new Set<string>();
    for (const doc of documents) ids.add(doc.id);

    // pages under a document, documents whose parent isn't published are under `undefined`
    const children = new Map<string | undefined, DocumentNode[]>();
    for (const doc of documents) {
      const parentId =
        doc.parentDocument && ids.has(doc.parentDocument.id) ? doc.parentDocument.id : undefined;
      const list = children.get(parentId);
      if (list) list.push(doc);
      else children.set(parentId, [doc]);
    }

    const files: File[] = [];
    const links = new Map<string, DocumentLink>();

    function place(docs: DocumentNode[], dir: string, nested: boolean) {
      const order = (doc: DocumentNode) =>
        nested ? (doc.subDocumentSortOrder ?? doc.sortOrder) : doc.sortOrder;
      docs.sort((a, b) => order(a) - order(b));

      const pages: string[] = [];
      for (const doc of docs) {
        let name = slugify(doc.title) || doc.slugId;
        if (pages.includes(name)) name = `${name}-${doc.slugId}`;
        pages.push(name);

        const folder = dir ? `${dir}/${name}` : name;
        const subPages = children.get(doc.id);
        const path = subPages ? `${folder}/index.mdx` : `${folder}.mdx`;
        const title = doc.title || doc.slugId;
        links.set(doc.slugId, { path, title });

        const linear: LinearPageData['linear'] = {
          id: doc.id,
          slugId: doc.slugId,
          title: doc.title,
          icon: doc.icon,
          url: doc.url,
          content: doc.content ?? '',
          createdAt: new Date(doc.createdAt),
          updatedAt: new Date(doc.updatedAt),
        };
        let compiled: Promise<CompiledPage> | undefined;
        const compilePage = () => (compiled ??= compile(linear.content, path, links));
        let loaded: Promise<LinearPageLoaded> | undefined;
        const load = () => (loaded ??= compilePage().then((page) => page(fileRoute)));
        const data: LinearPageData = {
          title,
          icon: doc.icon && /\p{Extended_Pictographic}/u.test(doc.icon) ? doc.icon : undefined,
          linear,
          load,
          async structuredData() {
            return (await load()).structuredData;
          },
        };
        compilers.set(data, compilePage);
        files.push({ type: 'page', path, data });

        if (subPages) place(subPages, folder, true);
      }
      files.push({ type: 'meta', path: dir ? `${dir}/meta.json` : 'meta.json', data: { pages } });
    }

    place(children.get(undefined) ?? [], '', false);
    return files;
  }

  return {
    client,
    fileRoute,
    dynamicSource({ filter, baseDir }) {
      return {
        baseDir,
        async files() {
          return toFiles(await fetchDocuments(filter));
        },
      };
    },
  };
}

function slugify(value: string): string {
  return value
    .normalize('NFKD')
    .replaceAll(/\p{M}/gu, '')
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{N}]+/gu, '-')
    .replaceAll(/^-|-$/g, '');
}
