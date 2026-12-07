import type { HeadingHookContext } from './heading-id';

const TocMarkerRegex = /\s*\[(!?)toc]/;

/** a heading hook: `[!toc]` hides a heading from the TOC, `[toc]` shows it only in the TOC */
export function tocHook<N extends { type: string; children?: N[] }>(
  heading: N,
  ctx: HeadingHookContext<N>,
): void {
  const last = heading.children?.at(-1);
  if (last?.type !== 'text' || 'data-fd-toc' in ctx.properties) return;
  const text = ctx.text(last);
  const match = TocMarkerRegex.exec(text);
  if (!match) return;

  ctx.properties['data-fd-toc'] = match[1] ? 'hidden' : 'only';
  ctx.setText(last, text.replace(TocMarkerRegex, ''));
}
