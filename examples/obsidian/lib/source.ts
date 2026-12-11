import { dynamicLoader } from 'fumadocs-core/source';
import { obsidian } from 'fumadocs-obsidian';
import { watchWithDevServer } from 'fumadocs-obsidian/dev/ws';

const vault = obsidian({
  dir: 'public/vault',
  url: (path) => `/vault/${path}`,
});

if (process.env.NODE_ENV === 'development') {
  void watchWithDevServer(vault);
}

const vaultLoader = dynamicLoader(vault.dynamicSource(), {
  baseUrl: '/docs',
});

export function getSource() {
  return vaultLoader.get();
}
