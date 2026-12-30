import type { ChatOptions, createChat } from './chat';
import type { KnowledgeSource } from './knowledge';

export type { ChatOptions } from './chat';

export interface FactoryOptions {
  /** @defaultValue `process.env.FACTORY_API_KEY` */
  apiKey?: string;
  /** @defaultValue the API of Factory Cloud */
  baseURL?: string;
}

/** something that was added to a source */
export interface Entry<T = unknown> {
  id: string;
  data: T;
  /** in ISO 8601 */
  createdAt: string;
}

/** A knowledge source that your app adds to. Pass it to `knowledge` in `factory.config.ts`, and to `chat()` when its readers can see all of it. */
export interface CloudSource<T = unknown> extends KnowledgeSource {
  /** Adds text or JSON of up to 16 KB. */
  add: (data: T) => Promise<Entry<T>>;
  /** Finds up to 200 entries, the best matches first. Without `query`, the newest ones first. */
  search: (input?: { query?: string; since?: Date }) => Promise<Entry<T>[]>;
  read: (id: string) => Promise<Entry<T>>;
}

export interface Factory {
  /** A source of this name, it exists once something is added. Entries are kept for 90 days. */
  source: <T = unknown>(name: string, options: { description: string }) => CloudSource<T>;
  /** Starts a run: for a job of `factory.config.ts`, for a request in your words, or for the latest changes of the code. */
  run: (task?: { job: string } | { prompt: string }) => Promise<{ id: string }>;
  /** A route handler for `useChat()` of the AI SDK, which answers the questions of readers from the docs. */
  chat: (options: ChatOptions) => (request: Request) => Promise<Response>;
}

/** The features of Factory Cloud for the server of your app. It reads the API key with the first request, so a build works without one. */
export function createFactory({
  apiKey,
  baseURL = 'https://factory.fumadocs.dev/api/v1',
}: FactoryOptions = {}): Factory {
  const keyOf = () => {
    const key = apiKey ?? process.env.FACTORY_API_KEY;
    if (!key) throw new Error('set `FACTORY_API_KEY`, or pass `apiKey` to `createFactory()`');
    return key;
  };

  async function call<T>(path: string, body?: object): Promise<T> {
    const response = await fetch(`${baseURL}/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { authorization: `Bearer ${keyOf()}`, 'content-type': 'application/json' },
      body: body && JSON.stringify(body),
      cache: 'no-store',
    });
    if (response.ok) return (await response.json()) as T;
    const { error } = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(`Factory Cloud: ${error ?? `it answered with the status ${response.status}`}`);
  }

  return {
    source<T>(name: string, { description }: { description: string }): CloudSource<T> {
      const path = `sources/${encodeURIComponent(name)}`;
      return {
        description,
        add: (data) => call(path, { data }),
        async search({ query, since } = {}) {
          const params = new URLSearchParams();
          if (query) params.set('query', query);
          if (since) params.set('since', since.toISOString());
          return (await call<{ entries: Entry<T>[] }>(`${path}?${params}`)).entries;
        },
        read: (id) => call(`${path}/${encodeURIComponent(id)}`),
      };
    },
    run: (task) => call('runs', task ?? {}),
    chat(options) {
      let chat: Promise<ReturnType<typeof createChat>> | undefined;
      return async (request) => {
        // it needs the AI SDK and a search engine, which the other features don't
        chat ??= import('./chat').then(({ createChat }) => createChat(options));
        return (await chat)(request, { apiKey: keyOf(), baseURL: `${baseURL}/chat` });
      };
    },
  };
}
