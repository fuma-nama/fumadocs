'use client';
import type { CSSProperties, ReactNode } from 'react';
import { createOpenAPIPage } from 'fumadocs-openapi/ui';
import { apiHighlighter } from '@/lib/highlighter';
import { cn } from '@/lib/cn';
import { move } from '../../ui/stage';

function Built({
  at,
  className,
  children,
}: {
  at: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn(move.render, className)} style={{ '--at': String(at) } as CSSProperties}>
      {children}
    </div>
  );
}

export const OpenAPIPage = createOpenAPIPage({
  highlighter: apiHighlighter,
  playground: { enabled: false },
  content: {
    renderOperationLayout: (slots) => (
      <div className="grid grid-cols-[minmax(0,1fr)_440px] items-start gap-x-6 @max-[480px]:grid-cols-1">
        <div className="flex min-w-0 flex-col gap-y-6">
          <Built at={0} className="@max-[480px]:hidden">
            {slots.header}
            {slots.apiPlayground}
            {slots.description}
          </Built>
          <Built at={5}>{slots.parameters}</Built>
          <Built at={10}>{slots.responses}</Built>
        </div>
        {/* a phone's screen holds the left column, from the parameters */}
        <Built at={7} className="@max-[480px]:hidden">
          {slots.apiExample}
        </Built>
      </div>
    ),
  },
});
