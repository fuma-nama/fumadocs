'use client';
import { DocsLayout } from 'fumadocs-ui/layouts/docs';
import * as Page from 'fumadocs-ui/layouts/docs/page';
import { createTree, getLayoutOptions } from './demo';
import { DemoPage } from './page';

const base = '/story/width';
const tree = createTree(base);

export interface WidthPreviewProps {
  '--fd-layout-width'?: '1200px' | '97rem' | '1800px';
}

export function WidthPreview({ '--fd-layout-width': width = '97rem' }: WidthPreviewProps) {
  return (
    <>
      <style>{`:root { --fd-layout-width: ${width}; }`}</style>
      <DocsLayout {...getLayoutOptions(base, { nav: { title: 'My Docs' } })} tree={tree}>
        <DemoPage tree={tree} components={Page} />
      </DocsLayout>
    </>
  );
}
