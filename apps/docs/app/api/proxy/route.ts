import { openapi } from '@/lib/openapi';

export const { POST } = openapi.scalar.createProxy({
  // origins of the `servers` defined in the documents of `lib/openapi.ts`
  allowedOrigins: [
    'https://galaxy.scalar.com',
    'https://void.scalar.com',
    'http://void.scalar.com',
    'https://factory.fumadocs.dev',
  ],
});
