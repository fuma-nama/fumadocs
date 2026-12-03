'use client';

import { Table } from '@heroui/react';
import type { ComponentProps, ReactNode } from 'react';

export function HeroTable({
  children,
  className,
  ...props
}: { children: ReactNode } & Omit<ComponentProps<'div'>, 'children'>) {
  // Keep native table markup intact for captions, spans, and header semantics.
  return (
    <Table variant="secondary" className={className} {...props}>
      <Table.ScrollContainer className="overflow-x-auto" data-notion-table-scroll="">
        {children}
      </Table.ScrollContainer>
    </Table>
  );
}
