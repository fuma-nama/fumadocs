import { createOpenAPI, type OpenAPIServer } from 'fumadocs-openapi/server';
import path from 'node:path';

const options = { proxyUrl: '/api/proxy', includeDocument: false };

/** by the ID of their document */
export const openapi: Record<string, OpenAPIServer> = {
  scalar: createOpenAPI({ ...options, input: { scalar: path.resolve('./scalar.yaml') } }),
  // a copy of https://factory.fumadocs.dev/api/v1/openapi.json, so builds don't depend on it
  factory: createOpenAPI({ ...options, input: { factory: path.resolve('./factory.json') } }),
};
