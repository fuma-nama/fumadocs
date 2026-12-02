'use client';
import { lazy, Suspense, useCallback, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import type { Document } from 'fumadocs-openapi';
import { cn } from '@/lib/cn';
import { Grille, Key } from '../../ui/material';
import m from '../../ui/material.module.css';
import { Body, Hint, type Pose, replay, Screen } from '../../ui/stage';

// The API page's code is the heaviest on the page: it renders on the server, and loads its code
// once the monitor nears the viewport.
let approach = () => {};
const near =
  typeof window === 'undefined'
    ? Promise.resolve()
    : new Promise<void>((resolve) => {
        approach = resolve;
      });

const OpenAPIPage = lazy(async () => {
  await near;
  return { default: (await import('./api')).OpenAPIPage };
});

function watch(element: HTMLElement | null) {
  if (!element) return;
  const observer = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      approach();
    },
    { rootMargin: '100% 0px' },
  );
  observer.observe(element);
  return () => observer.disconnect();
}

function markQuery(element: HTMLElement, field: string) {
  const query = new RegExp(`[?&]${field}=[^&'"\\s]*`);
  const update = () => {
    const ranges: Range[] = [];
    if (element.hasAttribute('data-added')) {
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const match = query.exec(node.nodeValue ?? '');
        if (!match) continue;
        const range = new Range();
        range.setStart(node, match.index);
        range.setEnd(node, match.index + match[0].length);
        ranges.push(range);
      }
    }
    CSS.highlights.set(field, new Highlight(...ranges));
  };
  const observer = new MutationObserver(update);
  observer.observe(element, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
  });
  update();
  return () => {
    observer.disconnect();
    CSS.highlights.delete(field);
  };
}

export function Monitor({
  wide,
  tall,
  file,
  path,
  field,
  before,
  after,
}: {
  wide: Pose;
  tall: Pose;
  file: string;
  path: string;
  field: string;
  before: Document;
  after: Document;
}) {
  const [revision, setRevision] = useState(1);
  const added = revision % 2 === 0;
  const screen = useCallback(
    (element: HTMLDivElement | null) => {
      if (!element) return;
      const stop = watch(element);
      const unmark = 'highlights' in CSS ? markQuery(element, field) : undefined;
      return () => {
        stop?.();
        unmark?.();
      };
    },
    [field],
  );

  return (
    <Body wide={wide} tall={tall} radius={18} baked>
      {/* on the face's grid: a 16 px margin, the 16:10 screen, a 16 px gutter, the 96 px panel */}
      <Screen className="top-[16px] bottom-[16px] left-[16px] w-[576px] @max-[480px]:top-[12px] @max-[480px]:right-[12px] @max-[480px]:bottom-[62px] @max-[480px]:left-[12px] @max-[480px]:w-auto">
        <div
          ref={screen}
          data-added={added || undefined}
          className="prose w-[920px] max-w-none overflow-hidden px-7 py-8 [zoom:0.613] @max-[480px]:w-[440px] @max-[480px]:[zoom:0.6] [&[data-added]_[id$='.rings']]:-mx-3 [&[data-added]_[id$='.rings']]:px-3 [&[data-added]_[id$='.rings']]:shadow-[inset_2px_0_var(--orange)] [&[data-added]_[id$='.rings']]:[--color-fd-primary:var(--orange)] [&_::highlight(rings)]:text-orange"
        >
          <Suspense>
            <OpenAPIPage
              showTitle
              showDescription
              payload={{ bundled: added ? after : before }}
              operations={[{ path, method: 'get' }]}
            />
          </Suspense>
        </div>
      </Screen>
      <div className="absolute top-[16px] right-[16px] bottom-[16px] flex w-[96px] flex-col items-center justify-between [--spacing:calc(var(--mm)/10)] @max-[480px]:top-auto @max-[480px]:right-[12px] @max-[480px]:bottom-[12px] @max-[480px]:left-[12px] @max-[480px]:h-[34px] @max-[480px]:w-auto @max-[480px]:flex-row">
        <div className="flex w-full flex-col items-center gap-[14px] @max-[480px]:w-auto">
          <div
            className={cn(
              m.glass,
              'grid w-full gap-[5px] rounded-[5px] px-[9px] py-[8px] font-mono text-[9.5px] leading-none tracking-[0.02em] text-white/85 @max-[480px]:flex @max-[480px]:gap-[8px] @max-[480px]:py-[7px]',
            )}
          >
            <span>{file}</span>
            <span className="text-white/45">rev {revision}</span>
          </div>
          <span className="relative h-84 w-310 @max-[480px]:hidden">
            <Grille className="absolute inset-0 size-full" />
          </span>
        </div>
        <span className="relative size-124">
          <Key
            label={
              added
                ? `Remove the ${field} parameter from the schema`
                : `Add the ${field} parameter to the schema`
            }
            icon={added ? Minus : Plus}
            variant="orange"
            onClick={(e) => {
              replay(e.currentTarget);
              setRevision(revision + 1);
            }}
            className="top-1/2 left-1/2"
          />
          <Hint
            used={revision > 1}
            className="top-1/2 left-1/2 size-124 -translate-1/2 rounded-full"
          />
        </span>
      </div>
    </Body>
  );
}
