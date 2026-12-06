import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

/**
 * Writes the preset of each language in `src/<locale>.ts` with General Translation: it keeps the translations of the
 * keys that packages still use and translates the missing ones.
 */

// the languages of General Translation, without regional variants and aliases (`no` of `nb`, `tl` of `fil`)
const locales = [
  'af',
  'am',
  'ar',
  'az',
  'be',
  'bg',
  'bn',
  'bs',
  'ca',
  'cs',
  'cy',
  'da',
  'de',
  'el',
  'eo',
  'es',
  'et',
  'eu',
  'fa',
  'fi',
  'fil',
  'fr',
  'ga',
  'gl',
  'gu',
  'ha',
  'he',
  'hi',
  'hr',
  'hu',
  'hy',
  'id',
  'ig',
  'is',
  'it',
  'ja',
  'ka',
  'kk',
  'kn',
  'ko',
  'la',
  'lt',
  'lv',
  'mk',
  'ml',
  'mn',
  'mr',
  'ms',
  'my',
  'nb',
  'nl',
  'nn',
  'pa',
  'pl',
  'pt',
  'ro',
  'ru',
  'sk',
  'sl',
  'so',
  'sq',
  'sr',
  'sr-Latn',
  'sv',
  'sw',
  'ta',
  'te',
  'th',
  'tr',
  'uk',
  'ur',
  'uz',
  'vi',
  'yo',
  'zgh',
  'zh-CN',
  'zh-TW',
];

/** the comment of each package's keys in presets, and its folder: its build writes the keys */
const packages: Record<string, string> = {
  'fumadocs-ui': 'base-ui',
  'shared API components': 'shared-api',
  'fumadocs-openapi': 'openapi',
  '@fumadocs/asyncapi': 'asyncapi',
  '@fumadocs/graphql': 'graphql',
  '@fumadocs/story': 'story',
  '@fumadocs/ai-chat': 'ai-chat',
};

const header = `import type { TranslationPreset } from 'fumadocs-core/i18n';
import type { Translations as UITranslations } from 'fumadocs-ui/i18n';
import type { Translations as OpenAPITranslations } from 'fumadocs-openapi/i18n';
import type { Translations as AsyncAPITranslations } from '@fumadocs/asyncapi/i18n';
import type { Translations as GraphQLTranslations } from '@fumadocs/graphql/i18n';
import type { Translations as StoryTranslations } from '@fumadocs/story/i18n';
import type { Translations as AIChatTranslations } from '@fumadocs/ai-chat/i18n';

type Translations = UITranslations &
  OpenAPITranslations &
  AsyncAPITranslations &
  GraphQLTranslations &
  StoryTranslations &
  AIChatTranslations;
`;

const groups: [comment: string, keys: string[]][] = [];
// `displayName` is written first
const seen = new Set(['displayName']);
for (const [comment, dir] of Object.entries(packages)) {
  const file = `../${dir}/src/.translations/keys.json`;
  const keys: string[] = [];
  for (const key of (JSON.parse(await readFile(file, 'utf8')) as string[]).sort()) {
    if (seen.has(key)) continue;
    seen.add(key);
    keys.push(key);
  }
  groups.push([comment, keys]);
}

const exec = promisify(execFile);
const errors: string[] = [];

/** a request with the credentials of the GT CLI: the saved login or `GT_API_KEY` */
async function translate(
  locale: string,
  requests: Record<string, { source: string; metadata: object }>,
): Promise<Record<string, { translation?: string; error?: string }>> {
  // a file, the CLI can't read large bodies from a busy pipe
  const input = path.join(tmpdir(), `gt-${randomUUID()}.json`);
  await writeFile(
    input,
    JSON.stringify({ requests, sourceLocale: 'en', targetLocale: locale, metadata: {} }),
  );
  try {
    const { stdout } = await exec(
      'gt',
      // the GT project of the docs, with its glossary
      [
        'api',
        '/v2/translate',
        '--method',
        'POST',
        '--input',
        input,
        '--config',
        '../../apps/docs/gt.config.json',
        '--header',
        'gt-api-version: 2026-03-06.v1',
        '--header',
        'Content-Type: application/json',
      ],
      { maxBuffer: 1 << 28 },
    );
    return JSON.parse(stdout);
  } finally {
    await rm(input);
  }
}

/** the variables and tags of a string, which translations keep */
const tokens = (s: string) =>
  Array.from(s.matchAll(/\{[^}]+\}|<[^>]+>/g), (m) => m[0])
    .sort()
    .join();

// notes follow the text without a space, like `Client certificate (X.509)(security scheme)`
const RegexNote = /(?<=\S)\(([^()]+)\)$/;

async function writePreset(locale: string) {
  const file = `src/${locale.toLowerCase()}.ts`;
  const name = locale.replace('-', '');
  const existing: Record<string, string> = existsSync(file)
    ? (await import(pathToFileURL(path.resolve(file)).href))[name]().value
    : {};

  const requests: Record<string, { source: string; metadata: object }> = {};
  for (const [, keys] of groups) {
    for (const key of keys) {
      if (key in existing) continue;
      const notes: string[] = [];
      let text = key;
      for (let match; (match = RegexNote.exec(text)); text = text.slice(0, match.index))
        notes.unshift(match[1]);
      requests[key] = {
        source: text,
        metadata: {
          dataFormat: 'ICU',
          context: `a UI string of Fumadocs, a documentation framework${notes.length > 0 ? `, notes: ${notes.join(', ')}` : ''}`,
        },
      };
    }
  }

  if (Object.keys(requests).length > 0) {
    for (const [key, { translation, error }] of Object.entries(await translate(locale, requests))) {
      if (translation !== undefined && tokens(translation) === tokens(requests[key].source))
        existing[key] = translation;
      else errors.push(`${locale} ${key}: ${error ?? `invalid translation ${translation}`}`);
    }
  }

  const native = new Intl.DisplayNames([locale], { type: 'language' }).of(locale)!;
  // Georgian has no title case, its uppercase letters are a separate style
  const displayName =
    existing.displayName ??
    (locale === 'ka' ? native : native[0].toLocaleUpperCase(locale) + native.slice(1));
  let content = `${header}\nconst translations = {\n  displayName: ${JSON.stringify(displayName)},\n`;
  for (const [comment, keys] of groups) {
    content += `\n  // ${comment}\n`;
    for (const key of keys)
      if (key in existing)
        content += `  ${JSON.stringify(key)}: ${JSON.stringify(existing[key])},\n`;
  }
  content += `};

/**
 * ${new Intl.DisplayNames(['en'], { type: 'language' }).of(locale)}
 */
export function ${name}(): TranslationPreset<keyof Translations> {
  return {
    name: ${JSON.stringify(locale)},
    value: translations,
  };
}
`;
  await writeFile(file, content);
}

// `pnpm translate ja fr` updates only these presets
const targets = process.argv.length > 2 ? process.argv.slice(2) : locales;
// a few languages at a time, each is one request
for (let i = 0; i < targets.length; i += 8)
  await Promise.all(targets.slice(i, i + 8).map(writePreset));

await exec('oxfmt', ['src']);
for (const error of errors) console.error(error);
if (errors.length > 0) process.exitCode = 1;
