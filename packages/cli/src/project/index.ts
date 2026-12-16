import fs from 'node:fs/promises';
import path from 'node:path';
import { detectFramework, detectPackageManager } from 'fuma-cli/detect';
import { isFumapress, type LoadedConfig } from '@/config';
import { exists } from '@/utils/fs';
import { find, parseSourceFile } from '@/codemod/shared';

export type PackageManager = NonNullable<Awaited<ReturnType<typeof detectPackageManager>>>['name'];

export type Framework = 'next' | 'react-router' | 'tanstack-start' | 'waku' | 'astro';

export interface FrameworkInfo {
  /** import specifier of `RootProvider` */
  provider: string;
  /** root file that imports the global CSS, relative to base dir */
  rootFile: string;
  /** routes directory, relative to base dir */
  routesDir: string;
  /** config file candidates (relative to cwd) that register bundler plugins */
  configFiles: string[];
  /** how to detect `static` mode from the config file */
  isStatic?: (config: string) => boolean;
}

export const frameworks: Record<Framework, FrameworkInfo> = {
  next: {
    provider: 'fumadocs-ui/provider/next',
    rootFile: 'app/layout.tsx',
    routesDir: 'app',
    configFiles: ['next.config.mjs', 'next.config.ts', 'next.config.js'],
    isStatic: (config) => /output:\s*['"]export['"]/.test(config),
  },
  'react-router': {
    provider: 'fumadocs-ui/provider/react-router',
    rootFile: 'root.tsx',
    routesDir: 'routes',
    configFiles: ['vite.config.ts'],
  },
  'tanstack-start': {
    provider: 'fumadocs-ui/provider/tanstack',
    rootFile: 'routes/__root.tsx',
    routesDir: 'routes',
    configFiles: ['vite.config.ts'],
    isStatic: (config) => /\bspa:\s*\{/.test(config),
  },
  waku: {
    provider: 'fumadocs-ui/provider/waku',
    rootFile: 'pages/_root.tsx',
    routesDir: 'pages',
    configFiles: ['waku.config.ts'],
  },
  astro: {
    provider: 'fumadocs-ui/provider/astro',
    rootFile: 'layouts/Layout.astro',
    routesDir: 'pages',
    configFiles: ['astro.config.mjs', 'astro.config.ts', 'astro.config.js', 'astro.config.mts'],
    // an adapter renders routes on request, even with static output
    isStatic: (config) => !/output:\s*['"]server['"]|\badapter:/.test(config),
  },
};

/** how docs content is loaded, detected from `lib/source.ts` */
export interface SourceInfo {
  /** `lib/source.ts` exports a `source` loader */
  loader: boolean;
  /** `lib/source.ts` exports `getSource()`, a runtime content source resolved on demand */
  dynamic: boolean;
  /** file configuring the collections, relative to cwd: `lib/source.ts` (Fumadocs MDX macro), `source.config.ts` or the Astro config; `null` for other content sources */
  collections: string | null;
  /** collections are loaded lazily, `structuredData` is a function */
  async: boolean;
  /** `getText('processed')` works, unless the collection sets `includeProcessedMarkdown: false` */
  processedMarkdown: boolean;
  /** content compiles with Sätteri: `@fumadocs/astro`, or `compiler: 'satteri'` of Fumadocs MDX */
  satteri: boolean;
  /** base URL of docs pages */
  baseUrl: string;
  /** content directory */
  dir: string;
}

export interface I18nInfo {
  /** the default locale is hidden from URLs (`hideLocale: 'default-locale'`) */
  optionalLocale: boolean;
}

export interface Project {
  /** a real path, like the paths git prints */
  cwd: string;
  framework: Framework;
  info: FrameworkInfo;
  /** prerendered to static HTML, no server at runtime */
  static: boolean;
  /** `press.config` exists */
  fumapress: boolean;
  /** `lib/i18n.ts` exists */
  i18n: I18nInfo | null;
  source: SourceInfo;
  packageManager: PackageManager;
  /** directory of app code, relative to `cwd` */
  baseDir: string;
  config: LoadedConfig;
  /** config file that registers bundler plugins, relative to `cwd` */
  configFile?: string;
  packageJson: {
    scripts?: Record<string, string>;
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
}

export function isSupportedFramework(v: string): v is Framework {
  return v in frameworks;
}

export async function loadProject(
  config: LoadedConfig,
  dir = process.cwd(),
  framework: Framework = assertFramework(config.framework),
): Promise<Project> {
  const cwd = await fs.realpath(dir);
  const info = frameworks[framework];
  const [packageJson, pm] = await Promise.all([
    fs
      .readFile(path.join(cwd, 'package.json'), 'utf-8')
      .then((content) => JSON.parse(content))
      .catch(() => ({})),
    detectPackageManager({ cwd }),
  ]);
  let configFile: string | undefined;
  let configContent: string | undefined;
  for (const file of info.configFiles) {
    if (await exists(path.join(cwd, file))) {
      configFile = file;
      configContent = await fs.readFile(path.join(cwd, file), 'utf-8');
      break;
    }
  }

  let isStatic = false;
  if (framework === 'react-router') {
    const content = await fs
      .readFile(path.join(cwd, 'react-router.config.ts'), 'utf-8')
      .catch(() => '');
    isStatic = /ssr:\s*false/.test(content);
  } else if (info.isStatic) {
    isStatic = info.isStatic(configContent ?? '');
  }

  const read = (file: string) => fs.readFile(path.join(cwd, file), 'utf-8').catch(() => null);
  const i18nConfig = await read(path.join(config.baseDir, 'lib/i18n.ts'));

  return {
    cwd,
    framework,
    info,
    static: isStatic,
    fumapress: await isFumapress(cwd),
    i18n:
      i18nConfig === null
        ? null
        : { optionalLocale: /hideLocale:\s*['"]default-locale['"]/.test(i18nConfig) },
    packageManager: pm?.name ?? 'npm',
    baseDir: config.baseDir,
    config,
    configFile,
    packageJson,
    source: await detectSource(cwd, config.baseDir, read, configFile, configContent),
  };
}

async function detectSource(
  cwd: string,
  baseDir: string,
  read: (file: string) => Promise<string | null>,
  configFile?: string,
  configContent?: string,
): Promise<SourceInfo> {
  let sourceFile = '';
  let source = '';
  for (const name of ['source.ts', 'source.tsx', 'source/index.ts', 'source/index.tsx']) {
    sourceFile = path.join(baseDir, 'lib', name);
    source = (await read(sourceFile)) ?? '';
    if (source) break;
  }
  let collections: string | null = null;
  let content = source;
  const astro = source.includes('@fumadocs/astro/source');
  if (source.includes('defineDocs(')) {
    collections = sourceFile;
  } else if (astro) {
    // the options of `fumadocs()` in Astro config
    collections = configFile ?? null;
    content = configContent ?? '';
  } else if (await exists(path.join(cwd, 'source.config.ts'))) {
    collections = 'source.config.ts';
    content = (await read(collections)) ?? '';
  }

  // the config can define other collections, read the options of the one `source` uses, like `docs` of `docs.toFumadocsSource()`
  const name = /(\w+)\.toFumadocsSource\(/.exec(source)?.[1];
  const collection =
    name &&
    collections &&
    find(
      parseSourceFile(collections, content).program,
      'VariableDeclarator',
      (node) => node.id.type === 'Identifier' && node.id.name === name,
    );
  if (collection) content = content.slice(collection.start!, collection.end!);

  let baseUrl = /baseUrl:\s*['"]([^'"]*)['"]/.exec(source)?.[1];
  // e.g. `baseUrl: docsRoute` from `lib/shared.ts`
  const ref = /baseUrl:\s*(\w+)/.exec(source)?.[1];
  if (!baseUrl && ref) {
    const shared = (await read(path.join(baseDir, 'lib/shared.ts'))) ?? '';
    baseUrl = new RegExp(`${ref}\\s*=\\s*['"]([^'"]*)['"]`).exec(shared)?.[1];
  }

  return {
    loader: /export const source\b/.test(source),
    dynamic: /export (const|(async )?function) getSource\b/.test(source),
    collections,
    // pages of Fumadocs MDX and Astro collections load their data on demand, unless `async: false`
    async: collections !== null && !/async:\s*false/.test(content),
    processedMarkdown: !/includeProcessedMarkdown:\s*false/.test(content),
    satteri: astro || /compiler:\s*['"]satteri['"]/.test(content),
    baseUrl: baseUrl ?? '/docs',
    dir: /dir:\s*['"]([^'"]*)['"]/.exec(content)?.[1] ?? 'content/docs',
  };
}

function assertFramework(framework: string): Framework {
  if (isSupportedFramework(framework)) return framework;
  throw new Error(
    `Unsupported framework "${framework}", supported: ${Object.keys(frameworks).join(', ')}.`,
  );
}

export { detectFramework };
