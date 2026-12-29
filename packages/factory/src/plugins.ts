import { readFileSync } from 'node:fs';
import type { FactoryPlugin } from './config';

export interface GeneralTranslationOptions {
  /** @defaultValue `npx gt translate` */
  command?: string;
}

/** Translates what a run changed with General Translation, in the same pull request. It needs `gt.config.json` next to `factory.config.ts`, and `GT_API_KEY`. */
export function generalTranslation({
  command = 'npx gt translate',
}: GeneralTranslationOptions = {}): FactoryPlugin {
  const { locales = [], defaultLocale } = JSON.parse(readFileSync('gt.config.json', 'utf8')) as {
    locales?: string[];
    defaultLocale?: string;
  };
  const ignore = ['**/gt-lock.json'];
  for (const locale of locales)
    if (locale !== defaultLocale) ignore.push(`**/*.${locale}.*`, `**/${locale}/**`);
  return {
    name: 'general-translation',
    ignore,
    async afterAgent({ exec }) {
      // it only sends what changed since its lockfile
      await exec(command);
    },
  };
}

export interface ScreenshotsOptions {
  /** The code that the screenshots show, relative to the root of the repository. Its changes take them again. */
  of: string[];
  /** @defaultValue `npm run screenshots` */
  command?: string;
}

/** Takes the screenshots of the docs again when the app changed. `npx @fumadocs/cli feature screenshots` sets up the command. */
export function screenshots({
  of,
  command = 'npm run screenshots',
}: ScreenshotsOptions): FactoryPlugin {
  return {
    name: 'screenshots',
    ignore: ['**/public/screenshots/**'],
    async afterAgent({ changed, exec }) {
      if (changed(...of)) await exec(command);
    },
  };
}
