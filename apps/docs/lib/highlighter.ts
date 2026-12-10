import { createHighlights } from 'fumadocs-core/highlight/highlights';
import githubLight from '@pierre/highlights/themes/github-light';
import vesper from '@pierre/highlights/themes/vesper';
import catppuccinLatte from '@pierre/highlights/themes/catppuccin-latte';
import catppuccinMocha from '@pierre/highlights/themes/catppuccin-mocha';

export const highlighter = createHighlights();

/** for code blocks of docs content */
export const contentHighlighter = createHighlights({
  themes: { light: catppuccinLatte, dark: catppuccinMocha },
});

/** for API pages and type tables */
export const apiHighlighter = createHighlights({
  themes: { light: githubLight, dark: vesper },
});
