'use client';
import type { ExampleRequest, PageOperationProps, ResponseTab } from '@/operation';
import { createContext, type FC, type ReactNode, use, useMemo } from 'react';
import type { Awaitable, Document, HttpMethods, OperationObject, PathItemObject } from '@/types';
import type { OperationItem, OpenAPIPageProps, WebhookItem } from '@/utils/pages/builder';
import type { DereferencedDocument } from '@/utils/document/dereference';
import { dereferenceBundledDocument } from '@/utils/document/dereference';
import type { MediaAdapter } from '@/requests/media/adapter';
import { defaultAdapters } from '@/requests/media/adapter';
import {
  type CodeUsageGeneratorRegistry,
  createCodeUsageGeneratorRegistry,
  type InlineCodeUsageGenerator,
} from '@/requests/generators';
import { registerDefault } from '@/requests/generators/all';
import { generate } from '@fumari/json-schema-ts';
import { getRaw } from '@scalar/json-magic/magic-proxy';
import type { JsonSchema } from '@fumadocs/json-schema';
import type { SchemaUIOptions } from 'shared-api/components/schema';
import { createDocumentCache } from 'shared-api/utils/document-cache';
import type { PlaygroundClientOptions } from '@/ui/playground/client';
import type { Highlighter } from 'fumadocs-core/highlight';
import { createPageComponents, type PageComponents } from 'shared-api/components/defaults';
import { ServerProvider } from './use-server';

/** components the UI renders through, so a page can replace them */
export interface OpenAPIComponents extends PageComponents {
  SchemaUI: FC<SchemaUIOptions>;
}

export interface GenerateTypeScriptDefinitionsContext {
  name: string;
  readOnly: boolean;
  writeOnly: boolean;
  doc: DereferencedDocument;
}

export interface OpenAPIRuntimeOptions {
  /**
   * Support other media types.
   */
  mediaAdapters?: Record<string, MediaAdapter>;
  /**
   * Set a prefix for storage keys.
   *
   * Useful when using multiple OpenAPI instances to prevent state conflicts.
   *
   * @defaultValue `fumadocs-openapi-`
   */
  storageKeyPrefix?: string;
  /** URL of the `createOAuthHandler()` route, the redirect URI of OAuth flows instead of the page */
  oauthRedirectUrl?: string;
  /**
   * Keep auth values and OAuth client credentials in `localStorage` instead of the tab session, with refresh tokens to refresh expired access tokens.
   *
   * Any script of your site can read them, and they stay until users clear them. Only enable it where docs are trusted, like testing internal APIs.
   */
  dangerouslyPersistSecrets?: boolean;
  /**
   * Generate example code usage for all endpoints.
   */
  codeUsages?: CodeUsageGeneratorRegistry;
  /**
   * Generate example code usage for each endpoint.
   */
  generateCodeSamples?: (options: {
    path: string;
    operation: OperationObject;
    method: HttpMethods;
    pathItem: PathItemObject;
  }) => InlineCodeUsageGenerator[];
  /**
   * Generate TypeScript definitions from JSON schema.
   *
   * Pass `false` to disable it.
   */
  generateTypeScriptDefinitions?:
    | ((
        schema: JsonSchema,
        ctx: GenerateTypeScriptDefinitionsContext,
      ) => Awaitable<string | undefined>)
    | false;
}

/**
 * The document and request options of the page, read from `useOpenAPI()`.
 */
export interface OpenAPIRuntime extends OpenAPIRuntimeOptions {
  doc: DereferencedDocument;
  proxyUrl?: string;
  mediaAdapters: Record<string, MediaAdapter>;
  storageKeyPrefix: string;
}

export interface APIPlaygroundProps {
  path: string;
  method: HttpMethods;
  operation: OperationObject;
  pathItem: PathItemObject;
}

export interface OperationPlaygroundOptions extends PlaygroundClientOptions {
  /**
   * @defaultValue true
   */
  enabled?: boolean;

  /**
   * Replace the renderer, e.g. the playground installed with Fumadocs CLI.
   */
  render?: (props: APIPlaygroundProps) => ReactNode;
}

export interface PageLayoutProps {
  operations?: { item: OperationItem; children: ReactNode }[];
  webhooks?: { item: WebhookItem; children: ReactNode }[];
}

/**
 * The options the UI renders with, read from `useRenderContext()`.
 */
export interface OpenAPIRenderOptions {
  /** the highlighter of code blocks, defaults to Highlights with the GitHub themes */
  highlighter?: Highlighter;

  /**
   * Show full response schema instead of only example response & Typescript definitions.
   *
   * @default true
   */
  showResponseSchema?: boolean;

  /**
   * Customize page content.
   */
  content?: {
    renderResponseTabs?: (options: { tabs: ResponseTab[] }, ctx: RenderContext) => ReactNode;

    renderRequestTabs?: (
      options: {
        route: string;
        items: ExampleRequest[];
        method: HttpMethods;
        pathItem: PathItemObject;
        operation: OperationObject;
      },
      ctx: RenderContext,
    ) => ReactNode;

    renderAPIExampleLayout?: (
      slots: {
        /** the select of example requests, only with `renderAPIExampleUsageTabs`, default usage tabs have it in their title */
        selector: ReactNode;
        usageTabs: ReactNode;
        responseTabs: ReactNode;
      },
      ctx: RenderContext,
    ) => ReactNode;

    /**
     * @param generators - codegens for API example usages
     */
    renderAPIExampleUsageTabs?: (
      generators: CodeUsageGeneratorRegistry,
      ctx: RenderContext,
    ) => ReactNode;

    /**
     * renderer of the entire page's layout (containing all operations & webhooks UI)
     */
    renderPageLayout?: (slots: PageLayoutProps, ctx: RenderContext) => ReactNode;

    renderOperationLayout?: (
      slots: {
        header: ReactNode;
        description: ReactNode;
        apiExample: ReactNode;
        apiPlayground: ReactNode;

        authSchemes: ReactNode;
        parameters: ReactNode;
        body: ReactNode;
        responses: ReactNode;
        callbacks: ReactNode;
      },
      context: {
        path: string;
        operation: OperationObject;
        method: HttpMethods;
        pathItem: PathItemObject;
        ctx: RenderContext;
      },
    ) => ReactNode;

    renderWebhookLayout?: (slots: {
      header: ReactNode;
      description: ReactNode;
      authSchemes: ReactNode;
      parameters: ReactNode;
      body: ReactNode;
      requests: ReactNode;
      responses: ReactNode;
      callbacks: ReactNode;
    }) => ReactNode;
  };

  /**
   * Info UI for JSON schemas.
   */
  schemaUI?: {
    /**
     * Show examples under the generated content of JSON schemas.
     *
     * @defaultValue false
     */
    showExample?: boolean;
  };

  /**
   * Customize API playground.
   */
  playground?: OperationPlaygroundOptions;
}

/**
 * The render options of the page with their defaults applied, read from `useRenderContext()`.
 */
export interface RenderContext extends OpenAPIRenderOptions {
  highlighter: Highlighter;
}

interface OpenAPIProviderProps extends OpenAPIRuntimeOptions, OpenAPIRenderOptions {
  highlighter: Highlighter;
  /** the bundled OpenAPI document */
  document: Document | Promise<Document>;
  proxyUrl?: string;
  components: OpenAPIComponents;
  children: ReactNode;
}

export interface CreateOpenAPIRendererOptions extends OpenAPIRuntimeOptions, OpenAPIRenderOptions {
  components: Partial<PageComponents> & {
    SchemaUI: FC<SchemaUIOptions>;
    /** renders an operation or webhook of the page */
    Operation: FC<PageOperationProps>;
    /** wraps the rendered operations and webhooks */
    Layout?: FC<PageLayoutProps>;
  };
  /** load documents left out of page props (`includeDocument: false`) by ID, in server rendering too */
  loadDocument?: (id: string) => Promise<Document>;
}

const OpenAPIContext = createContext<OpenAPIRuntime | null>(null);
const ComponentsContext = createContext<OpenAPIComponents | null>(null);
const OptionsContext = createContext<RenderContext | null>(null);

/**
 * The runtime of the API page: the document and request options.
 */
export function useOpenAPI(): OpenAPIRuntime {
  const ctx = use(OpenAPIContext);
  if (!ctx) throw new Error('Component must be used under <OpenAPIProvider />');

  return ctx;
}

export function useComponents(): OpenAPIComponents {
  const components = use(ComponentsContext);
  if (!components) throw new Error('Component must be used under <OpenAPIProvider />');

  return components;
}

/**
 * The render options of the page, available under a page created with `createOpenAPIRenderer()`.
 */
export function useRenderContext(): RenderContext {
  const ctx = use(OptionsContext);
  if (!ctx) throw new Error('Component must be used under <OpenAPIProvider />');

  return ctx;
}

/**
 * Generate TypeScript definitions of a JSON schema, `undefined` when disabled.
 */
export function useTypeScriptDefinitions(
  schema: JsonSchema | undefined,
  options: Pick<GenerateTypeScriptDefinitionsContext, 'name' | 'readOnly' | 'writeOnly'>,
): string | undefined {
  const runtime = useOpenAPI();
  const { name, readOnly, writeOnly } = options;
  const result = useMemo(() => {
    if (!schema || !runtime.generateTypeScriptDefinitions) return;
    return runtime.generateTypeScriptDefinitions(schema, {
      name,
      readOnly,
      writeOnly,
      doc: runtime.doc,
    });
  }, [runtime, schema, name, readOnly, writeOnly]);

  // assume it is on server component when returned async
  return result instanceof Promise ? use(result) : result;
}

function OpenAPIProvider({
  document: input,
  mediaAdapters,
  codeUsages,
  generateCodeSamples,
  generateTypeScriptDefinitions,
  proxyUrl,
  storageKeyPrefix = 'fumadocs-openapi-',
  oauthRedirectUrl,
  dangerouslyPersistSecrets,
  highlighter,
  showResponseSchema,
  content,
  schemaUI,
  playground,
  components,
  children,
}: OpenAPIProviderProps) {
  const document = input instanceof Promise ? use(input) : input;
  const runtime = useMemo<OpenAPIRuntime>(
    () => ({
      doc: dereferenceBundledDocument(document),
      mediaAdapters: { ...defaultAdapters, ...mediaAdapters },
      codeUsages,
      generateCodeSamples,
      generateTypeScriptDefinitions,
      proxyUrl,
      storageKeyPrefix,
      oauthRedirectUrl,
      dangerouslyPersistSecrets,
    }),
    [
      document,
      mediaAdapters,
      codeUsages,
      generateCodeSamples,
      generateTypeScriptDefinitions,
      proxyUrl,
      storageKeyPrefix,
      oauthRedirectUrl,
      dangerouslyPersistSecrets,
    ],
  );
  const render = useMemo<RenderContext>(
    () => ({ highlighter, showResponseSchema, content, schemaUI, playground }),
    [highlighter, showResponseSchema, content, schemaUI, playground],
  );

  return (
    <OpenAPIContext value={runtime}>
      <ComponentsContext value={components}>
        <OptionsContext value={render}>
          <ServerProvider
            servers={runtime.doc.dereferenced.servers}
            storageKeyPrefix={runtime.storageKeyPrefix}
          >
            {children}
          </ServerProvider>
        </OptionsContext>
      </ComponentsContext>
    </OpenAPIContext>
  );
}

let defaultCodeUsages: CodeUsageGeneratorRegistry | undefined;

const defaultTypeScriptDefinitions: OpenAPIRuntimeOptions['generateTypeScriptDefinitions'] = (
  schema,
  ctx,
) => {
  if (typeof schema !== 'object') return;

  try {
    // `generate` resolves `$ref`s against the schema root itself,
    // spread the bundled document into the root so in-document refs are resolvable
    return generate(
      { ...(ctx.doc.bundled as object), ...getRaw(schema) },
      { name: ctx.name, readOnly: ctx.readOnly, writeOnly: ctx.writeOnly },
    );
  } catch (e) {
    console.warn('Failed to generate typescript schema:', e);
  }
};

/**
 * `createOpenAPIRenderer()` with its code usages and TypeScript definitions, it highlights through the `highlighter`
 * you pass.
 */
export function createRenderer(options: CreateOpenAPIRendererOptions): FC<OpenAPIPageProps> {
  return createOpenAPIBaseRenderer({
    ...options,
    codeUsages:
      options.codeUsages ??
      (defaultCodeUsages ??= registerDefault(createCodeUsageGeneratorRegistry())),
    generateTypeScriptDefinitions:
      options.generateTypeScriptDefinitions ?? defaultTypeScriptDefinitions,
  });
}

/**
 * `createOpenAPIRenderer()` with nothing built in: it highlights through the `highlighter` you pass,
 * and generates code usages and TypeScript definitions only when you pass them.
 */
export function createOpenAPIBaseRenderer({
  components,
  loadDocument,
  ...rest
}: CreateOpenAPIRendererOptions): FC<OpenAPIPageProps> {
  const { highlighter } = rest;
  if (!highlighter) throw new Error('[Fumadocs] pass a `highlighter` for code blocks');
  const options = { ...rest, highlighter };
  const { Operation, Layout = DefaultLayout } = components;
  const load = createDocumentCache<Document>();
  const slots: OpenAPIComponents = {
    SchemaUI: components.SchemaUI,
    // fills the Markdown, code block and heading slots the page didn't replace
    ...createPageComponents({ highlighter, components }),
  };

  function Content({ showTitle, showDescription, operations, webhooks }: OpenAPIPageProps) {
    const { dereferenced, resolve } = useOpenAPI().doc;
    const ctx = useRenderContext();
    const layout: PageLayoutProps = {
      operations: operations?.map((item) => {
        const pathItem = resolve(dereferenced.paths?.[item.path]);
        if (!pathItem)
          throw new Error(`[Fumadocs OpenAPI] Path not found in OpenAPI schema: ${item.path}`);
        const operation = pathItem[item.method];
        if (!operation)
          throw new Error(
            `[Fumadocs OpenAPI] Method ${item.method} not found in operation: ${item.path}`,
          );

        return {
          item,
          children: (
            <Operation
              key={`${item.path}:${item.method}`}
              type="operation"
              path={item.path}
              method={item.method}
              operation={operation}
              pathItem={pathItem}
              showTitle={showTitle}
              showDescription={showDescription}
            />
          ),
        };
      }),
      webhooks: webhooks?.map((item) => {
        const pathItem = resolve(dereferenced.webhooks?.[item.name]);
        if (!pathItem)
          throw new Error(`[Fumadocs OpenAPI] Webhook not found in OpenAPI schema: ${item.name}`);
        const operation = pathItem[item.method];
        if (!operation)
          throw new Error(
            `[Fumadocs OpenAPI] Method ${item.method} not found in webhook: ${item.name}`,
          );

        return {
          item,
          children: (
            <Operation
              key={`${item.name}:${item.method}`}
              type="webhook"
              path={`/${item.name}`}
              method={item.method}
              operation={operation}
              pathItem={pathItem}
              showTitle={showTitle}
              showDescription={showDescription}
            />
          ),
        };
      }),
    };

    if (ctx.content?.renderPageLayout) return ctx.content.renderPageLayout(layout, ctx);
    return <Layout {...layout} />;
  }

  return function OpenAPIPage(props) {
    let document: Document | Promise<Document> | undefined;
    let proxyUrl: string | undefined;
    if ('preloaded' in props) {
      document = props.preloaded.docs[props.document];
      proxyUrl = props.preloaded.proxyUrl;
    } else {
      document = props.payload.bundled;
      proxyUrl = props.payload.proxyUrl;
    }
    if (!document) {
      if (!props.document || !loadDocument)
        throw new Error(
          `[Fumadocs OpenAPI] the document "${props.document}" is not in the page props, pass \`loadDocument\` to \`createOpenAPIPage()\``,
        );
      // loaded outside of the provider, which suspends on it
      document = load(props.document, loadDocument);
    }

    return (
      <OpenAPIProvider {...options} document={document} proxyUrl={proxyUrl} components={slots}>
        <Content {...props} />
      </OpenAPIProvider>
    );
  };
}

function DefaultLayout({ operations, webhooks }: PageLayoutProps) {
  return (
    <>
      {operations?.map((item) => item.children)}
      {webhooks?.map((item) => item.children)}
    </>
  );
}
