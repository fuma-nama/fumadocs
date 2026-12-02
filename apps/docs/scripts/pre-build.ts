import { buildRegistry } from './build-registry.ts';

await buildRegistry().catch((e) => {
  console.error('Failed to run pre build script', e);
  process.exit(1);
});
