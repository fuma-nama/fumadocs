import { createElement, type ReactNode } from 'react';
import { createRenderer, type Component } from './server.core';

export { asMarkdown, jsxComponents, type MarkdownTag, type MarkdownTarget } from './server.core';

type RenderToStaticMarkup = typeof import('react-dom/server').renderToStaticMarkup;

let renderToStaticMarkup: RenderToStaticMarkup | null | undefined;
let loader: Promise<RenderToStaticMarkup | null> | undefined;
let rendering = false;
let probeResult: ReactNode | Promise<ReactNode> = null;

function Probe({ component, props }: { component: Component; props: unknown }) {
  probeResult = component(props);
  return null;
}

function callWithReact(
  render: RenderToStaticMarkup | null,
  component: Component,
  props: unknown,
): ReactNode | Promise<ReactNode> {
  if (!render || rendering) return component(props);

  probeResult = null;
  rendering = true;
  try {
    render(createElement(Probe, { component, props }));
    return probeResult;
  } finally {
    probeResult = null;
    rendering = false;
  }
}

/**
 * Call a component inside a React render so components using hooks don't emit `Invalid hook call` warnings in dev
 * on non-RSC runtimes (e.g. Astro, TanStack Start, React Router).
 */
function invokeWithReact(component: Component, props: unknown): ReactNode | Promise<ReactNode> {
  if (renderToStaticMarkup !== undefined) {
    return callWithReact(renderToStaticMarkup, component, props);
  }
  loader ??= import('react-dom/server').then(
    (m) => (renderToStaticMarkup = m.renderToStaticMarkup),
    () => (renderToStaticMarkup = null),
  );
  return loader.then((render) => callWithReact(render, component, props));
}

const renderer = createRenderer(invokeWithReact);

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
