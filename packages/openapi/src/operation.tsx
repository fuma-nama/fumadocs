'use client';
import { createContext, type ReactNode, use, useMemo, useSyncExternalStore } from 'react';
import { useTranslations } from '@fuma-translate/react';
import { isBinary, sample } from '@fumadocs/json-schema';
import { joinURL } from 'shared-api/utils/url';
import { getRaw } from '@scalar/json-magic/magic-proxy';
import type {
  HttpMethods,
  MediaTypeObject,
  OperationObject,
  ParameterObject,
  PathItemObject,
  ResponseObject,
  SecuritySchemeObject,
  ServerObject,
} from '@/types';
import type { RawRequestData, RequestData } from '@/requests/types';
import {
  type CodeUsageGeneratorRegistry,
  createCodeUsageGeneratorRegistry,
  type InlineCodeUsageGenerator,
  pathnameFromRequest,
} from '@/requests/generators';
import { encodeRequestData } from '@/requests/media/encode';
import { getExampleValue, getOperationTitle, getPreferredType, methodKeys } from '@/utils/schema';
import { getExampleRequests } from '@/utils/get-example-requests';
import { useOpenAPI, useRenderContext } from '@/utils/create-page';
import { getDefaultAuth } from '@/playground/auth';
import { ServerProvider, useServer } from '@/utils/use-server';

export interface OperationParameters {
  in: 'path' | 'query' | 'header' | 'cookie';
  items: OperationParameter[];
}

/** a resolved parameter, with the `name` and `in` required by OpenAPI */
export type OperationParameter = ParameterObject & {
  name: string;
  in: OperationParameters['in'];
};

export interface OperationSecurity {
  key: string;
  scopes: string[];
  /** `undefined` when the document doesn't define the scheme */
  scheme?: SecuritySchemeObject;
}

export interface OperationResponse {
  status: string;
  response: ResponseObject;
  /** media types of the response, resolved */
  content: Record<string, MediaTypeObject>;
}

export interface OperationCallback {
  name: string;
  path: string;
  method: HttpMethods;
  pathItem: PathItemObject;
  operation: OperationObject;
}

/** the operation and its resolved details, all read-only */
export interface OperationInfo {
  type: 'operation' | 'webhook';
  path: string;
  method: HttpMethods;
  operation: OperationObject;
  pathItem: PathItemObject;

  title: string;
  description?: string;
  /** resolved request body with its media types, `undefined` when it has none */
  requestBody?: {
    description?: string;
    required?: boolean;
    content: Record<string, MediaTypeObject>;
  };
  /** resolved parameters grouped by location, empty groups omitted */
  parameters: OperationParameters[];
  /** alternative security requirements, always empty for webhooks */
  security: OperationSecurity[][];
  responses: OperationResponse[];
  /** callbacks flattened into webhook operations */
  callbacks: OperationCallback[];
  /** code usage generators, including the inline code samples of operation */
  codeUsages: CodeUsageGeneratorRegistry;
}

export interface ExampleRequest {
  id: string;
  name: string;
  description?: string;
  data: RawRequestData;
  encoded: RequestData;
  /** pathname of the request, with path parameters and query encoded */
  pathname: string;
}

export interface ResponseExample {
  /**
   * generated/defined example data
   */
  sample: unknown;

  label: ReactNode;

  /**
   * description (in Markdown)
   */
  description?: string;
}

export interface ResponseTab {
  /**
   * HTTP response code
   */
  code: string;

  response: ResponseObject;
  /**
   * media type of response
   */
  mediaType: string | null;

  examples?: ResponseExample[];
}

/** props of the component rendering an operation or webhook of a page */
export interface PageOperationProps {
  type: 'operation' | 'webhook';
  path: string;
  method: HttpMethods;
  operation: OperationObject;
  pathItem: PathItemObject;
  showTitle?: boolean;
  showDescription?: boolean;
}

export interface OperationProviderProps {
  /** @defaultValue 'operation' */
  type?: 'operation' | 'webhook';
  path: string;
  method: HttpMethods;
  operation: OperationObject;
  pathItem: PathItemObject;
  children: ReactNode;
}

type ExampleListener = (item: ExampleRequest) => void;

interface OperationState {
  info: OperationInfo;
  parameters: ParameterObject[];
  examples: ExampleRequest[];
  /** the selected example, subscribe to follow its changes */
  getExample: () => string | undefined;
  setExample: (id: string) => void;
  update: (data: RawRequestData, encoded?: RequestData) => void;
  /** listeners are called on selection and updates */
  subscribe: (listener: ExampleListener) => () => void;
}

const OperationContext = createContext<OperationState | null>(null);
const parameterLocations = ['path', 'query', 'header', 'cookie'] as const;

/** a sequential media type with only `itemSchema` has the array of its items as its content (OpenAPI 3.2) */
function resolveMedia(mediaType: string, media: MediaTypeObject): MediaTypeObject {
  const { schema, itemSchema } = media;
  if (!schema && itemSchema) return { ...media, schema: { type: 'array', items: itemSchema } };
  // the schema of raw binary is empty, only its media type describes it (OpenAPI 3.1)
  if (
    typeof schema === 'object' &&
    !('$ref' in schema) &&
    !schema.type &&
    isBinary({ contentMediaType: mediaType })
  )
    return { ...media, schema: { contentMediaType: mediaType, ...schema } };
  return media;
}

export function OperationProvider({
  type = 'operation',
  path,
  method,
  operation,
  pathItem,
  children,
}: OperationProviderProps) {
  const runtime = useOpenAPI();
  const { playground } = useRenderContext();
  const state = useMemo<OperationState>(() => {
    const { dereferenced, resolve } = runtime.doc;

    const body = resolve(operation.requestBody);
    let requestBody: OperationInfo['requestBody'];
    if (body?.content && Object.keys(body.content).length > 0) {
      const content: Record<string, MediaTypeObject> = {};
      for (const [mediaType, item] of Object.entries(body.content)) {
        content[mediaType] = resolveMedia(mediaType, resolve(item));
      }
      requestBody = { description: body.description, required: body.required, content };
    }

    // operation parameters override the path item's
    const resolvedParameters: ParameterObject[] = [];
    const keys = new Set<string>();
    for (const list of [operation.parameters, pathItem.parameters]) {
      for (const item of list ?? []) {
        const param = resolve(item);
        const key = `${param.in}:${param.name}`;
        if (keys.has(key)) continue;

        keys.add(key);
        resolvedParameters.push(param);
      }
    }
    const parameters: OperationParameters[] = [];
    for (const location of parameterLocations) {
      const items = resolvedParameters.filter(
        (param): param is OperationParameter => param.in === location && param.name !== undefined,
      );
      if (items.length > 0) parameters.push({ in: location, items });
    }

    const security: OperationSecurity[][] = [];
    if (type === 'operation') {
      const schemes = dereferenced.components?.securitySchemes;
      for (const requirement of operation.security ?? dereferenced.security ?? []) {
        const entries = Object.entries(requirement);
        if (entries.length === 0) continue;
        security.push(
          entries.map(([key, scopes]) => ({ key, scopes, scheme: resolve(schemes?.[key]) })),
        );
      }
    }

    const responses: OperationResponse[] = [];
    for (const [status, item] of Object.entries(operation.responses ?? {})) {
      const response = resolve(item);
      const content: Record<string, MediaTypeObject> = {};
      for (const [mediaType, media] of Object.entries(response.content ?? {})) {
        content[mediaType] = resolveMedia(mediaType, resolve(media));
      }
      responses.push({ status, response, content });
    }

    const callbacks: OperationCallback[] = [];
    for (const [name, item] of Object.entries(operation.callbacks ?? {})) {
      for (const [callbackPath, rawPathItem] of Object.entries(resolve(item))) {
        const callback = resolve(rawPathItem);
        for (const callbackMethod of methodKeys) {
          const callbackOperation = callback[callbackMethod];
          if (!callbackOperation) continue;
          callbacks.push({
            name,
            path: callbackPath,
            method: callbackMethod,
            pathItem: callback,
            operation: callbackOperation,
          });
        }
      }
    }

    const codeUsages = createCodeUsageGeneratorRegistry(runtime.codeUsages);
    if (type === 'operation') {
      for (const gen of runtime.generateCodeSamples?.({ path, operation, method, pathItem }) ??
        []) {
        codeUsages.addInline(gen);
      }
      for (const inline of operation['x-codeSamples'] ?? []) {
        codeUsages.addInline(inline as InlineCodeUsageGenerator);
      }
    }

    const examples = getExampleRequests({
      path,
      method,
      requestBody,
      parameters: resolvedParameters,
      mediaAdapters: runtime.mediaAdapters,
      // the auth playgrounds start with, so code usages don't change once they mount
      auth:
        type === 'operation'
          ? getDefaultAuth(runtime, {
              operation,
              providers: playground?.authProviders,
              transform: playground?.transformAuthInputs,
            })
          : undefined,
    }) as ExampleRequest[];
    for (const item of examples) {
      item.pathname = pathnameFromRequest(path, item.encoded);
    }

    const info: OperationInfo = {
      type,
      path,
      method,
      operation,
      pathItem,
      title: getOperationTitle(operation, pathItem, path),
      description: operation.description ?? pathItem.description,
      requestBody,
      parameters,
      security,
      responses,
      callbacks,
      codeUsages,
    };

    return {
      info,
      parameters: resolvedParameters,
      examples,
      ...createExampleStore(
        examples,
        operation['x-exclusiveCodeSample'] ?? operation['x-selectedCodeSample'] ?? examples[0]?.id,
        path,
        (data) => encodeRequestData(data, runtime.mediaAdapters, resolvedParameters),
      ),
    };
  }, [runtime, playground, type, path, method, operation, pathItem]);

  const content = <OperationContext value={state}>{children}</OperationContext>;
  const servers = operation.servers ?? pathItem.servers;
  if (!servers) return content;

  return (
    <ServerProvider servers={servers as ServerObject[]} storageKeyPrefix={runtime.storageKeyPrefix}>
      {content}
    </ServerProvider>
  );
}

/** an external store, so selecting examples doesn't re-render the entire operation */
function createExampleStore(
  examples: ExampleRequest[],
  selected: string | undefined,
  path: string,
  encode: (data: RawRequestData) => RequestData,
): Pick<OperationState, 'getExample' | 'setExample' | 'update' | 'subscribe'> {
  const listeners = new Set<ExampleListener>();
  function notify(item: ExampleRequest) {
    for (const listener of listeners) listener(item);
  }

  return {
    getExample: () => selected,
    setExample(id) {
      const item = examples.find((item) => item.id === id);
      if (!item) return;

      selected = id;
      notify(item);
    },
    update(data, encoded = encode(data)) {
      const item = examples.find((item) => item.id === selected);
      if (!item) return;
      // persistent changes
      item.data = data;
      item.encoded = encoded;
      item.pathname = pathnameFromRequest(path, encoded);
      notify(item);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

function useOperationState(): OperationState {
  const ctx = use(OperationContext);
  if (!ctx) throw new Error('Component must be used under <OperationProvider />');

  return ctx;
}

export function useOperation(): OperationInfo {
  return useOperationState().info;
}

/**
 * Example requests of the operation, and the selected one.
 *
 * It doesn't follow the updates of items, use `useExampleRequest()` for the data of selected one.
 */
export function useExampleRequests(): {
  items: ExampleRequest[];
  selected: string | undefined;
  select: (id: string) => void;
  /** update the data of selected example */
  update: (data: RawRequestData) => void;
} {
  const { examples, getExample, setExample, update, subscribe } = useOperationState();
  const selected = useSyncExternalStore(subscribe, getExample, getExample);

  return { items: examples, selected, select: setExample, update };
}

function useSelectedExample(): ExampleRequest | undefined {
  const { examples, getExample, subscribe } = useOperationState();
  // items are updated in place, `encoded` changes on both selection and updates
  const getSnapshot = () => examples.find((item) => item.id === getExample())?.encoded;
  const encoded = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  return examples.find((item) => item.encoded === encoded);
}

/**
 * Data of the selected example request, following its updates.
 */
export function useExampleRequest(): RawRequestData | undefined {
  return useSelectedExample()?.data;
}

/**
 * Generate the code usage of the selected example request with the generator `id`.
 *
 * @returns `undefined` when the generator or the example is unavailable
 */
export function useCodeUsage(id: string): string | undefined {
  const { mediaAdapters } = useOpenAPI();
  const { info } = useOperationState();
  const { server, resolveUrl } = useServer();
  const codegen = info.codeUsages.get(id);
  const { encoded, pathname } = useSelectedExample() ?? {};

  return useMemo(() => {
    if (!encoded || !pathname || !codegen) return;

    return codegen.generate(
      // a sample without a server points to a placeholder host, not the docs site
      { ...encoded, url: server ? resolveUrl(pathname) : joinURL('https://example.com', pathname) },
      {
        mediaAdapters,
        custom: null,
      },
    );
  }, [encoded, pathname, server, resolveUrl, codegen, mediaAdapters]);
}

/**
 * Responses of the operation, with example values of their preferred media type.
 */
export function useResponseExamples(): ResponseTab[] {
  const { responses } = useOperation();
  const { resolve } = useOpenAPI().doc;
  const t = useTranslations({ note: 'operation page' });

  return useMemo(() => {
    const tabs: ResponseTab[] = [];

    for (const { status: code, response, content } of responses) {
      const media = getPreferredType(content) ?? null;
      const responseOfType = media ? content[media] : null;
      const tab: ResponseTab = { code, response, mediaType: media };

      if (responseOfType?.examples) {
        tab.examples = [];

        for (const [key, item] of Object.entries(responseOfType.examples)) {
          const example = resolve(item);
          const sample = getExampleValue(example);
          // e.g. examples with `externalValue`
          if (sample === undefined) continue;

          tab.examples.push({
            label:
              example.summary ??
              t('Example {key}', {
                variables: { key },
              }),
            sample,
            description: example.description,
          });
        }
      } else if (responseOfType?.example !== undefined) {
        tab.examples = [{ label: t('Example'), sample: getRaw(responseOfType.example) }];
      } else if (responseOfType?.schema) {
        // without the properties hidden from responses, like in Schema UI
        const value = sample(responseOfType.schema, { skipWriteOnly: true });
        tab.examples = [{ label: t('Example'), sample: value }];
      }

      tabs.push(tab);
    }

    return tabs;
  }, [responses, resolve, t]);
}
