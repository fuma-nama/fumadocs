import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, expect, test, vi } from 'vitest';
import { createServer } from 'vite';
import { getConfig } from '../src';

// realpath: the crawl resolves symlinks, and macOS keeps its temp dir behind one
const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'fumadocs-vite-')));

afterAll(() => fs.rm(root, { recursive: true, force: true }));
afterEach(() => vi.restoreAllMocks());

async function writePkg(dir: string, pkgJson: object) {
  const target = path.join(root, dir);
  await fs.mkdir(target, { recursive: true });
  await fs.writeFile(path.join(target, 'package.json'), JSON.stringify(pkgJson));
}

await writePkg('.', {
  name: 'app',
  dependencies: { 'fumadocs-fixture': '*' },
});
await writePkg('node_modules/fumadocs-fixture', {
  name: 'fumadocs-fixture',
  type: 'module',
  exports: { '.': './index.js' },
  dependencies: { 'mdx-lib': '*', 'cjs-lib': '*', 'mixed-lib': '*', 'shared-lib': '*' },
});
// ESM intermediate carrying a declaration-only dependency, like `@mdx-js/mdx` > `@types/mdx`.
// It also reaches `shared-lib` and `cjs-lib` again, and forms a cycle with `cycle-lib`
await writePkg('node_modules/mdx-lib', {
  name: 'mdx-lib',
  type: 'module',
  exports: { '.': './index.js' },
  dependencies: { '@types/mdx': '*', 'shared-lib': '*', 'cjs-lib': '*', 'cycle-lib': '*' },
});
await writePkg('node_modules/cycle-lib', {
  name: 'cycle-lib',
  type: 'module',
  exports: { '.': './index.js' },
  dependencies: { 'mdx-lib': '*', 'shared-lib': '*' },
});
await writePkg('node_modules/@types/mdx', {
  name: '@types/mdx',
  main: '',
  types: 'index.d.ts',
  exports: {
    '.': './index.d.ts',
    './types': './types.d.ts',
    './types.js': './types.d.ts',
    './package.json': './package.json',
  },
});
// CJS with an export map, like `use-sync-external-store`
await writePkg('node_modules/cjs-lib', {
  name: 'cjs-lib',
  exports: {
    '.': './index.js',
    './shim': {
      'react-native': './shim/index.native.js',
      default: './shim/index.js',
    },
    './shim/index.js': './shim/index.js',
    './package.json': './package.json',
  },
});
// CJS whose `./types` subpath resolves to a declaration file
await writePkg('node_modules/mixed-lib', {
  name: 'mixed-lib',
  exports: {
    '.': { require: './index.cjs', types: './index.d.ts' },
    './types': './types.d.ts',
  },
});
// CJS reachable through several chains of different lengths
await writePkg('node_modules/shared-lib', {
  name: 'shared-lib',
  main: 'index.js',
});

test('pre-bundles CJS runtime entries only, never declaration files (#3492)', async () => {
  const config = await getConfig({ root, isBuild: false });

  expect(config.optimizeDeps).toEqual({
    include: [
      'fumadocs-fixture > cjs-lib',
      'fumadocs-fixture > cjs-lib/shim',
      'fumadocs-fixture > mixed-lib',
      'fumadocs-fixture > shared-lib',
    ],
    exclude: ['fumadocs-fixture'],
  });
  expect(config.ssr.noExternal).toEqual(['fumadocs-fixture']);
});

test('keeps Base UI imports unbundled when Fumadocs UI is installed (#4196)', async () => {
  await writePkg('base-ui-app', {
    name: 'base-ui-app',
    dependencies: { 'fumadocs-ui': '*', '@base-ui/react': '*' },
  });
  await writePkg('base-ui-app/node_modules/fumadocs-ui', {
    name: 'fumadocs-ui',
    type: 'module',
    exports: './index.js',
    dependencies: { '@base-ui/react': '*' },
  });
  await writePkg('base-ui-app/node_modules/@base-ui/react', {
    name: '@base-ui/react',
    type: 'module',
    exports: { './dialog': './dialog.js', './navigation-menu': './navigation-menu.js' },
    dependencies: { 'cjs-lib': '*' },
  });
  await writePkg('base-ui-app/node_modules/@base-ui/react/node_modules/cjs-lib', {
    name: 'cjs-lib',
    main: 'index.js',
  });
  await fs.writeFile(
    path.join(root, 'base-ui-app/node_modules/@base-ui/react/node_modules/cjs-lib/index.js'),
    'exports.value = 1;',
  );

  const app = path.join(root, 'base-ui-app');
  await fs.writeFile(
    path.join(app, 'index.html'),
    '<script type="module" src="/main.js"></script>',
  );
  await fs.writeFile(
    path.join(app, 'main.js'),
    "import '@base-ui/react/dialog'; import 'fumadocs-ui';",
  );
  await fs.writeFile(
    path.join(app, 'node_modules/fumadocs-ui/index.js'),
    "import '@base-ui/react/navigation-menu';",
  );
  await fs.writeFile(
    path.join(app, 'node_modules/@base-ui/react/context.js'),
    'export const context = {};',
  );
  for (const entry of ['dialog', 'navigation-menu']) {
    await fs.writeFile(
      path.join(app, `node_modules/@base-ui/react/${entry}.js`),
      "export { context } from './context.js';",
    );
  }

  const config = await getConfig({ root: app, isBuild: false });
  expect(config.ssr.noExternal).toEqual(['fumadocs-ui']);
  expect(config.optimizeDeps.include).toEqual(['@base-ui/react > cjs-lib']);
  expect((await getConfig({ root, isBuild: false })).optimizeDeps.exclude).not.toContain(
    '@base-ui/react',
  );

  const server = await createServer({
    ...config,
    root: app,
    configFile: false,
    logLevel: 'silent',
    server: { port: 0 },
  });
  try {
    await server.listen();
    const transformed = await server.transformRequest('/main.js');
    expect(transformed?.code).toContain('/node_modules/@base-ui/react/dialog.js');
    expect(transformed?.code).not.toContain('/node_modules/.vite/deps/');
    const dialog = await server.transformRequest('/node_modules/@base-ui/react/dialog.js');
    const menu = await server.transformRequest('/node_modules/@base-ui/react/navigation-menu.js');
    expect(dialog?.code).toContain('/node_modules/@base-ui/react/context.js');
    expect(menu?.code).toContain('/node_modules/@base-ui/react/context.js');
  } finally {
    await server.close();
  }
});

test('optimizes CommonJS dependencies of a separate app Base UI copy', async () => {
  await writePkg('two-base-app', {
    name: 'two-base-app',
    dependencies: { 'fumadocs-ui': '*', '@base-ui/react': '*' },
  });
  await writePkg('two-base-app/node_modules/fumadocs-ui', {
    name: 'fumadocs-ui',
    type: 'module',
    exports: './index.js',
    dependencies: { '@base-ui/react': '*' },
  });
  const appBase = 'two-base-app/node_modules/@base-ui/react';
  const uiBase = 'two-base-app/node_modules/fumadocs-ui/node_modules/@base-ui/react';
  for (const base of [appBase, uiBase]) {
    await writePkg(base, {
      name: '@base-ui/react',
      type: 'module',
      exports: { './dialog': './dialog.js' },
      dependencies: { 'cjs-lib': '*' },
    });
    await writePkg(`${base}/node_modules/cjs-lib`, {
      name: 'cjs-lib',
      main: 'index.js',
    });
    await fs.writeFile(path.join(root, base, 'dialog.js'), "export { value } from 'cjs-lib';");
    await fs.writeFile(
      path.join(root, base, 'node_modules/cjs-lib/index.js'),
      'exports.value = 1;',
    );
  }
  const app = path.join(root, 'two-base-app');
  await fs.writeFile(
    path.join(app, 'index.html'),
    '<script type="module" src="/main.js"></script>',
  );
  await fs.writeFile(
    path.join(app, 'main.js'),
    "import '@base-ui/react/dialog'; import 'fumadocs-ui';",
  );
  await fs.writeFile(
    path.join(app, 'node_modules/fumadocs-ui/index.js'),
    "import '@base-ui/react/dialog';",
  );

  const config = await getConfig({ root: app, isBuild: false });
  const server = await createServer({
    ...config,
    root: app,
    configFile: false,
    logLevel: 'silent',
    server: { port: 0 },
  });
  try {
    await server.listen();
    const dialog = await server.transformRequest('/node_modules/@base-ui/react/dialog.js');
    expect(dialog?.code).toContain('/node_modules/.vite/deps/');
    expect(dialog?.code).not.toContain('/node_modules/@base-ui/react/node_modules/cjs-lib/');
    const uiDialog = await server.transformRequest(
      '/node_modules/fumadocs-ui/node_modules/@base-ui/react/dialog.js',
    );
    expect(uiDialog?.code).toContain('/node_modules/.vite/deps/');
    expect(uiDialog?.code).not.toEqual(dialog?.code);
  } finally {
    await server.close();
  }
});

test('reads each package.json once, whatever the number of chains reaching it (#3599)', async () => {
  // fresh module: an install-state file above the temp dir (e.g. `~/node_modules/.package-lock.json`)
  // lets earlier tests memoize the crawl for this root
  vi.resetModules();
  const { getConfig } = await import('../src');
  const readFile = vi.spyOn(fs, 'readFile');
  await getConfig({ root, isBuild: false });

  const reads = readFile.mock.calls.map(([file]) => path.relative(root, String(file)));
  expect(reads.sort()).toEqual([
    'node_modules/@types/mdx/package.json',
    'node_modules/cjs-lib/package.json',
    'node_modules/cycle-lib/package.json',
    'node_modules/fumadocs-fixture/package.json',
    'node_modules/mdx-lib/package.json',
    'node_modules/mixed-lib/package.json',
    'node_modules/shared-lib/package.json',
    'package.json',
  ]);
});

test('memoizes the crawl until the installed packages change', async () => {
  const memoRoot = path.join(root, 'memo');
  await writePkg('memo', { name: 'memo-app', dependencies: { 'fumadocs-fixture': '*' } });
  const installState = path.join(memoRoot, 'node_modules/.pnpm/lock.yaml');
  await fs.mkdir(path.dirname(installState), { recursive: true });
  await fs.writeFile(installState, 'lockfileVersion: 1');

  const readFile = vi.spyOn(fs, 'readFile');
  const first = await getConfig({ root: memoRoot, isBuild: false });
  expect(first.optimizeDeps.include).toContain('fumadocs-fixture > shared-lib');
  const readsOnFirstCall = readFile.mock.calls.length;
  expect(readsOnFirstCall).toBeGreaterThan(0);

  // same install: served from memory
  const second = await getConfig({ root: memoRoot, isBuild: false });
  expect(readFile.mock.calls.length).toBe(readsOnFirstCall);
  expect(second).toEqual(first);

  // an install ran: the crawl runs again
  await fs.writeFile(installState, 'lockfileVersion: 2\n');
  await getConfig({ root: memoRoot, isBuild: false });
  expect(readFile.mock.calls.length).toBe(readsOnFirstCall * 2);
});
