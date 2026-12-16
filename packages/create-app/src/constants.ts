import { fileURLToPath } from 'node:url';
import versionPkg from '../../create-app-versions/package.json';
import * as corePkg from '../../core/package.json';
import * as mdxPkg from '../../mdx/package.json';
import * as uiPkg from '../../ui/package.json';
import * as astroPkg from '../../astro/package.json';
import * as factoryPkg from '../../factory/package.json';

export const sourceDir = fileURLToPath(new URL(`../`, import.meta.url).href);

export const isCI = Boolean(process.env.CI);

export interface TemplateInfo {
  value:
    | '+next+fuma-docs-mdx'
    | 'astro'
    | 'waku'
    | 'react-router'
    | 'react-router-spa'
    | 'tanstack-start'
    | 'tanstack-start-spa'
    | '+next+fuma-docs-mdx+static';
  label: string;
  appDir: string;
  /**
   * path to root provider, relative to `appDir`
   */
  rootProviderPath: string;
  hint?: string;
  /**
   * rename files when copying from template
   */
  rename?: (name: string) => string;
}

export const templates: TemplateInfo[] = [
  {
    value: '+next+fuma-docs-mdx',
    label: 'Next.js: Fumadocs MDX',
    hint: 'recommended: powerful and mature',
    appDir: '',
    rootProviderPath: 'app/layout.tsx',
  },
  {
    value: 'waku',
    label: 'Waku: Fumadocs MDX',
    hint: 'recommended: fast and simple',
    appDir: 'src',
    rootProviderPath: 'components/provider.tsx',
  },
  {
    value: '+next+fuma-docs-mdx+static',
    label: 'Next.js Static: Fumadocs MDX',
    appDir: '',
    rootProviderPath: 'components/provider.tsx',
  },
  {
    value: 'react-router',
    label: 'React Router: Fumadocs MDX (not RSC)',
    appDir: 'app',
    rootProviderPath: 'root.tsx',
  },
  {
    value: 'react-router-spa',
    label: 'React Router SPA: Fumadocs MDX (not RSC)',
    hint: 'SPA mode allows you to host the site statically, compatible with a CDN.',
    appDir: 'app',
    rootProviderPath: 'root.tsx',
  },
  {
    value: 'tanstack-start',
    label: 'Tanstack Start: Fumadocs MDX (not RSC)',
    appDir: 'src',
    rootProviderPath: 'routes/__root.tsx',
  },
  {
    value: 'tanstack-start-spa',
    label: 'Tanstack Start SPA: Fumadocs MDX (not RSC)',
    hint: 'SPA mode allows you to host the site statically, compatible with a CDN.',
    appDir: 'src',
    rootProviderPath: 'routes/__root.tsx',
  },
  {
    value: 'astro',
    label: 'Astro: Content Collections',
    appDir: 'src',
    rootProviderPath: 'components/provider.tsx',
  },
];

// reading single fields keeps the rest of each `package.json` out of the bundle
export const depVersions = {
  ...versionPkg.dependencies,
  [corePkg.name]: corePkg.version,
  [mdxPkg.name]: mdxPkg.version,
  [uiPkg.name]: uiPkg.version,
  [astroPkg.name]: astroPkg.version,
  [factoryPkg.name]: factoryPkg.version,
};
