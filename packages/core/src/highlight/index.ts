import type { ReactNode } from 'react';
import type { Root } from 'hast';
import { type Components, toJsx } from '@/utils/hast-to-jsx';
import { createHighlights, type HighlightsHighlighter, type HighlightsOptions } from './highlights';

/**
 * A syntax highlighter, like Highlights.
 */
export interface Highlighter {
  /** Load what highlighting the languages needs, for highlighters loading it on demand. Unsupported languages are highlighted as plain text. */
  loadLanguage?: (...langs: string[]) => Promise<void>;
  /** Highlight code into `pre > code > span.line`, with `meta` added to `<pre>`. */
  codeToHast: (code: string, options: HighlightCodeOptions) => Root;
}

export interface HighlightCodeOptions {
  lang: string;
  /**
   * `inline` renders the content of `<code>` only.
   *
   * @defaultValue 'classic'
   */
  structure?: 'classic' | 'inline';
  /** Attributes of the code block, like its title. */
  meta?: Record<string, unknown>;
}

export type HighlightHastOptions = HighlightCodeOptions &
  HighlightsOptions & {
    /** Highlight with your own highlighter; `HighlightsOptions` are ignored when passed. */
    highlighter?: Highlighter;
  };

export type HighlightOptions = HighlightHastOptions & {
  components?: Partial<Components>;
};

let defaultHighlighter: HighlightsHighlighter | undefined;

export async function highlightHast(code: string, options: HighlightHastOptions): Promise<Root> {
  const { lang, structure, meta } = options;
  const highlighter = resolveHighlighter(options);

  await highlighter.loadLanguage?.(lang);
  return highlighter.codeToHast(code, { lang, structure, meta });
}

export async function highlight(
  code: string,
  { components, ...options }: HighlightOptions,
): Promise<ReactNode> {
  return toJsx(await highlightHast(code, options), { components });
}

function resolveHighlighter(options: HighlightHastOptions): Highlighter {
  if (options.highlighter) return options.highlighter;
  const { lang: _, structure: _s, meta: _m, highlighter: _h, ...highlightsOptions } = options;
  for (const key in highlightsOptions) {
    if (highlightsOptions[key as keyof typeof highlightsOptions] !== undefined) {
      return createHighlights(highlightsOptions);
    }
  }
  return (defaultHighlighter ??= createHighlights());
}
