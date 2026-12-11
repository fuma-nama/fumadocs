'use client';

import { ChevronDown } from 'lucide-react';
import type { TOCItemType } from 'fumadocs-core/toc';
import type { ComponentProps } from 'react';
import { cn } from '@/utils/cn';
import { useTranslations } from '@fuma-translate/react';

export interface InlineTocProps extends ComponentProps<'details'> {
  items: TOCItemType[];
  defaultOpen?: boolean;
}

export function InlineTOC({ items, defaultOpen, className, children, ...props }: InlineTocProps) {
  const t = useTranslations({ note: 'inline table of contents' });

  return (
    <details
      open={defaultOpen}
      // visitors can toggle it before hydration
      suppressHydrationWarning
      {...props}
      className={cn(
        'group not-prose rounded-lg border bg-fd-card text-fd-card-foreground',
        className,
      )}
    >
      <summary className="inline-flex w-full items-center justify-between px-4 py-2.5 font-medium [&::-webkit-details-marker]:hidden">
        {children ?? t('Table of Contents')}
        <ChevronDown className="size-4 transition-transform duration-200 group-open:rotate-180" />
      </summary>
      <div className="flex flex-col p-4 pt-0 text-sm text-fd-muted-foreground">
        {items.map((item) => (
          <a
            key={item.url}
            href={item.url}
            className="border-s py-1.5 hover:text-fd-accent-foreground"
            style={{
              paddingInlineStart: 12 * Math.max(item.depth - 1, 0),
            }}
          >
            {item.title}
          </a>
        ))}
      </div>
    </details>
  );
}
