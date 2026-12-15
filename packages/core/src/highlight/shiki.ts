import type {
  BundledLanguage,
  BundledTheme,
  CodeOptionsMeta,
  CodeOptionsThemes,
  CodeToHastOptionsCommon,
  HighlighterCore,
  ThemeRegistrationAny,
} from 'shiki';
import type { Highlighter, HighlightCodeOptions } from '.';
import type { Awaitable, DistributiveOmit } from '@/types';

export type ShikiHighlighterOptions = DistributiveOmit<
  CodeToHastOptionsCommon<BundledLanguage> &
    CodeOptionsMeta &
    CodeOptionsThemes<BundledTheme> & {
      fallbackLanguage?: BundledLanguage | (string & {});
    },
  'lang'
>;

export interface ShikiHighlighter extends Required<Highlighter> {
  /** Create a highlighter with `options` in place of its own, like other transformers. */
  override: (options: Partial<ShikiHighlighterOptions>) => ShikiHighlighter;
}

/**
 * Use Shiki as a highlighter, `options` apply to every code block. A function creates the Shiki instance in
 * `loadLanguage()`, which loads the bundled languages and themes it needs.
 */
export function createShikiHighlighter(
  shiki: HighlighterCore | (() => Awaitable<HighlighterCore>),
  shikiOptions: ShikiHighlighterOptions,
): ShikiHighlighter {
  const { fallbackLanguage = 'text', ...options } = shikiOptions;
  let instance = typeof shiki === 'function' ? undefined : shiki;
  let creating: Promise<HighlighterCore> | undefined;
  // languages `loadLanguage()` couldn't load, highlighted as the fallback language
  const fallbacks = new Set<string>();

  function getCodeOptions({ lang, structure = options.structure, meta }: HighlightCodeOptions) {
    return {
      ...options,
      lang: fallbacks.has(lang) ? fallbackLanguage : lang,
      structure,
      meta: options.meta ? { ...options.meta, ...meta } : meta,
    };
  }

  async function getShiki() {
    if (instance) return instance;
    creating ??= Promise.resolve((shiki as () => Awaitable<HighlighterCore>)()).catch((error) => {
      creating = undefined;
      throw error;
    });
    return (instance = await creating);
  }

  const loading = new Map<string, Promise<void>>();
  async function load(lang: string) {
    const [highlighter, { isSpecialLang }] = await Promise.all([getShiki(), import('shiki/core')]);
    await Promise.all([
      loadMissingTheme(
        highlighter,
        'theme' in options ? [options.theme] : Object.values(options.themes),
      ),
      loadMissingLanguage(highlighter, [lang, fallbackLanguage]),
    ]);

    if (!isSpecialLang(lang) && !highlighter.getLoadedLanguages().includes(lang)) {
      fallbacks.add(lang);
    }
  }

  return {
    async loadLanguage(...langs) {
      const tasks: Promise<void>[] = [];
      for (const lang of langs) {
        let task = loading.get(lang);
        if (!task) {
          loading.set(lang, (task = load(lang)));
          task.catch(() => loading.delete(lang));
        }
        tasks.push(task);
      }
      await Promise.all(tasks);
    },
    codeToHast(code, codeOptions) {
      if (!instance) throw new Error('[Fumadocs] call `loadLanguage()` before highlighting.');
      return instance.codeToHast(code, getCodeOptions(codeOptions));
    },
    override(overrides) {
      // share one Shiki instance with the highlighter it overrides
      return createShikiHighlighter(instance ?? getShiki, {
        ...shikiOptions,
        ...overrides,
      } as ShikiHighlighterOptions);
    },
  };
}

async function loadMissingTheme(
  highlighter: HighlighterCore,
  themes: (ThemeRegistrationAny | string | undefined)[],
) {
  const bundled = highlighter.getBundledThemes();
  const loaded = highlighter.getLoadedThemes();
  const missing: (ThemeRegistrationAny | string)[] = [];
  for (const theme of themes) {
    if (theme === undefined) continue;
    // `getTheme` would re-normalize a theme object on every call
    if (
      typeof theme === 'string'
        ? theme in bundled && !loaded.includes(theme)
        : theme.name === undefined || !loaded.includes(theme.name)
    )
      missing.push(theme);
  }

  if (missing.length > 0) await highlighter.loadTheme(...(missing as never[]));
}

async function loadMissingLanguage(highlighter: HighlighterCore, langs: string[]) {
  const bundled = highlighter.getBundledLanguages();
  const loaded = highlighter.getLoadedLanguages();
  const missing = langs.filter((lang) => lang in bundled && !loaded.includes(lang));

  if (missing.length > 0) await highlighter.loadLanguage(...(missing as never[]));
}
