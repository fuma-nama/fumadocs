import type { ReactNode } from 'react';
import type { Root } from 'hast';
import { type Components, toJsx } from '@/utils/hast-to-jsx';
import { createHighlights, type HighlightsHighlighter } from './highlights';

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

export interface HighlightHastOptions extends HighlightCodeOptions {
  /** @defaultValue Highlights with its default options */
  highlighter?: Highlighter;
}

export interface HighlightOptions extends HighlightHastOptions {
  components?: Partial<Components>;
}

let defaultHighlighter: HighlightsHighlighter | undefined;

export async function highlightHast(code: string, options: HighlightHastOptions): Promise<Root> {
  const { highlighter = (defaultHighlighter ??= createHighlights()), ...codeOptions } = options;

  await highlighter.loadLanguage?.(codeOptions.lang);
  return highlighter.codeToHast(code, codeOptions);
}

export async function highlight(code: string, options: HighlightOptions): Promise<ReactNode> {
  const { components, ...rest } = options;

  return toJsx(await highlightHast(code, rest), { components });
}
