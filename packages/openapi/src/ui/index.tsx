'use client';
import type { FC } from 'react';
import { createHighlights } from 'fumadocs-core/highlight/highlights';
import type { CreateOpenAPIRendererOptions } from '@/utils/create-page';
import type {
  OpenAPIPageProps,
  OpenAPIPageProps_Preloaded,
  OpenAPIPageProps_Spec,
} from '@/utils/pages/builder';
import { createOpenAPIPageBase } from './base';

export type { OpenAPIPageProps, OpenAPIPageProps_Spec, OpenAPIPageProps_Preloaded };

export interface CreateOpenAPIPageOptions extends Omit<CreateOpenAPIRendererOptions, 'components'> {
  /**
   * Replace parts of the UI, e.g. the ones installed with Fumadocs CLI.
   */
  components?: Partial<CreateOpenAPIRendererOptions['components']>;
}

/**
 * Create `<OpenAPIPage />` (a client component).
 */
export function createOpenAPIPage(options: CreateOpenAPIPageOptions = {}): FC<OpenAPIPageProps> {
  return createOpenAPIPageBase({
    ...options,
    highlighter: options.highlighter ?? createHighlights(),
  });
}
