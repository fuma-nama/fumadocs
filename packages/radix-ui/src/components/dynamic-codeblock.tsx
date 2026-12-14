'use client';
import { Suspense, useState } from 'react';
import { createHighlights, type HighlightsOptions } from 'fumadocs-core/highlight/highlights';
import type { HighlightOptions } from 'fumadocs-core/highlight';
import * as Base from './dynamic-codeblock.core';

export interface DynamicCodeblockProps extends Omit<
  Base.DynamicCodeblockProps,
  'highlighter' | 'components'
> {
  /** Options of the highlighter, like `themes`, read on the first render. */
  options?: HighlightsOptions & Pick<HighlightOptions, 'components'>;
}

export function DynamicCodeBlock({ options, ...props }: DynamicCodeblockProps) {
  const [highlighter] = useState(() => createHighlights(options));
  const node = (
    <Base.DynamicCodeBlock highlighter={highlighter} components={options?.components} {...props} />
  );

  // a parent boundary suspending on it would discard `highlighter`
  return props.wrapInSuspense === false ? <Suspense>{node}</Suspense> : node;
}
