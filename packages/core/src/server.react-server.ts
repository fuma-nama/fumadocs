import { createRenderer } from './server.core';

export { asMarkdown, jsxComponents, type MarkdownTag, type MarkdownTarget } from './server.core';

const renderer = createRenderer();

/**
 * Render a React tree into a Markdown document.
 */
export const renderToMarkdown = renderer.renderToMarkdown;

/**
 * Render a page element into Markdown, `undefined` when its component doesn't call `asMarkdown()`.
 */
export const renderRoute = renderer.renderRoute;

/**
 * Tagged template for Markdown, interpolated values can be strings, React nodes, promises, or arrays of them.
 *
 * Use `md\`${children}\`` inside a component to stringify its children before manipulating them, the result is not
 * trimmed so block-level output keeps its trailing blank line.
 *
 * Formatters (Prettier, oxfmt) format `md` templates as Markdown and may move the content onto its own indented lines,
 * so a leading empty line, the indentation before the closing backtick and the common indentation are removed.
 */
export const md = renderer.md;
