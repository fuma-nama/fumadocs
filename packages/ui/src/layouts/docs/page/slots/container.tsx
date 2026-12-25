'use client';

import type { ComponentProps } from 'react';
import { useDocsPage } from '..';
import { cn } from '@/utils/cn';

export function Container(props: ComponentProps<'article'>) {
  const { full, tocEnabled } = useDocsPage();

  return (
    <main
      className={cn(
        'grid [grid-area:main] justify-items-center',
        tocEnabled && 'xl:layout:[--fd-toc-width:268px]',
      )}
      data-layout-main=""
    >
      <article
        data-layout-content=""
        data-full={full}
        {...props}
        id="nd-page"
        className={cn(
          'flex flex-col min-w-0 w-full max-w-[900px] px-4 py-6 gap-4 md:px-6 md:pt-8 xl:px-8 xl:pt-14',
          'md:in-data-[sidebar-collapsed=true]:pt-16 xl:in-data-[sidebar-collapsed=true]:pt-14',
          full && 'max-w-[1168px]',
          props.className,
        )}
      >
        {props.children}
      </article>
    </main>
  );
}
