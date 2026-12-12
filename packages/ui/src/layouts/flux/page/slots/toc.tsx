'use client';

import * as Base from '@/components/toc';
import { useTranslations } from '@fuma-translate/react';
import { useTreePath } from '@/contexts/tree';
import { cn } from '@/utils/cn';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { ChevronDown } from 'lucide-react';
import {
  type ComponentProps,
  type ReactNode,
  createContext,
  use,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from 'react';
import * as TocDefault from '@/components/toc/default';
import * as TocClerk from '@/components/toc/clerk';
import * as TocBlock from '@/components/toc/block';
import { createPortal } from 'react-dom';

const TocPopoverContext = createContext<{
  open: boolean;
  setOpen: (open: boolean) => void;
} | null>(null);

const variants = { normal: TocDefault, clerk: TocClerk, block: TocBlock };

export type TOCProviderProps = Base.TOCProviderProps;

export const { TOCProvider } = Base;

export type TOCProps = {
  container?: ComponentProps<'div'>;
  trigger?: ComponentProps<'button'>;
  content?: ComponentProps<'div'>;

  /**
   * Custom content in TOC container, before the main TOC
   */
  header?: ReactNode;

  /**
   * Custom content in TOC container, after the main TOC
   */
  footer?: ReactNode;
} & (
  | {
      style?: 'normal';
      list?: TocDefault.TOCItemsProps;
    }
  | {
      style: 'clerk';
      list?: TocClerk.TOCItemsProps;
    }
  | {
      style: 'block';
      list?: TocBlock.TOCItemsProps;
    }
);

export function TOC({
  container,
  trigger,
  content,
  header,
  footer,
  style = 'normal',
  list,
}: TOCProps) {
  const items = Base.useTOCItems();
  const { TOCItems, TOCEmpty, TOCItem } = variants[style];

  if (items.length === 0 && !header && !footer) return;

  return (
    <PageTOCPopover {...container}>
      <PageTOCPopoverContent {...content}>
        {header}
        <Base.TOCScrollArea className="ms-px">
          <TOCItems {...list}>
            {items.length === 0 && <TOCEmpty />}
            {items.map((item) => (
              <TOCItem key={item.url} item={item} />
            ))}
          </TOCItems>
        </Base.TOCScrollArea>
        {footer}
      </PageTOCPopoverContent>
      <PageTOCPopoverTrigger {...trigger} />
    </PageTOCPopover>
  );
}

function PageTOCPopover(props: ComponentProps<'div'>) {
  const [container, setContainer] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const element = document.getElementById('flux-layout-slot');
    if (!element) return;
    setContainer(element);
  }, []);

  if (!container) return;
  return createPortal(<PageTOCPopoverPhysical {...props} />, container);
}

function PageTOCPopoverPhysical({ className, children, ...rest }: ComponentProps<'div'>) {
  const t = useTranslations({ note: 'table of contents' });
  const ref = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);

  const onClick = useEffectEvent((e: Event) => {
    if (!open) return;

    if (ref.current && !ref.current.contains(e.target as HTMLElement)) setOpen(false);
  });

  useEffect(() => {
    window.addEventListener('click', onClick);

    return () => {
      window.removeEventListener('click', onClick);
    };
  }, []);

  return (
    <TocPopoverContext
      value={useMemo(
        () => ({
          open,
          setOpen,
        }),
        [setOpen, open],
      )}
    >
      <Collapsible
        open={open}
        onOpenChange={setOpen}
        data-toc-popover=""
        role="navigation"
        aria-label={t('On this page')}
        className={cn('relative h-9 animate-fd-fade-in', className)}
        {...rest}
      >
        <header
          ref={ref}
          // not the page banner
          role="none"
          className={cn(
            'absolute w-full bottom-0 border rounded-xl transition-colors bg-fd-secondary text-fd-secondary-foreground backdrop-blur-sm',
            open && 'shadow-lg bg-fd-popover/80 text-fd-popover-foreground',
          )}
        >
          {children}
        </header>
      </Collapsible>
    </TocPopoverContext>
  );
}

/** every label stays mounted, the current one waits for the others to leave */
function labelClass(index: number, current: number): string {
  return cn(
    'col-start-1 row-start-1 truncate transition-[translate,opacity,visibility] duration-100 ease-out motion-reduce:transition-none',
    // a literal `translate`, Safari ignores the variables of Tailwind's `translate-*` in `@starting-style`
    'starting:[translate:0_--spacing(2.5)] starting:opacity-0',
    index === current ? 'delay-100' : 'invisible opacity-0',
    index < current && '-translate-y-2.5',
    index > current && 'translate-y-2.5',
  );
}

function PageTOCPopoverTrigger({ className, ...props }: ComponentProps<'button'>) {
  const t = useTranslations({ note: 'table of contents' });
  const { open } = use(TocPopoverContext)!;
  const items = Base.useItems();
  const selectedIdx = items.findIndex((item) => item.active);
  const path = useTreePath().at(-1);
  const current = open ? -1 : selectedIdx;

  return (
    <CollapsibleTrigger
      className={cn(
        'flex w-full h-8.5 items-center text-sm text-fd-muted-foreground gap-2.5 px-2 text-start focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-fd-ring [&_svg]:size-4',
        className,
      )}
      data-toc-popover-trigger=""
      {...props}
    >
      <ProgressCircle
        value={(items.findLastIndex((item) => item.active) + 1) / Math.max(1, items.length)}
        max={1}
        className={cn('shrink-0', open && 'text-fd-primary')}
      />
      <span className={cn('grid flex-1', open && 'text-fd-popover-foreground')}>
        <span key={path?.$id ?? ':toc'} className={labelClass(-1, current)}>
          {path ? path.name : t('On this page')}
        </span>
        {items.map((item, i) => (
          <span key={item.original.url} className={labelClass(i, current)}>
            {item.original.title}
          </span>
        ))}
      </span>

      <ChevronDown className={cn('shrink-0 transition-transform', open && 'rotate-180')} />
    </CollapsibleTrigger>
  );
}

interface ProgressCircleProps extends Omit<ComponentProps<'svg'>, 'strokeWidth'> {
  value: number;
  strokeWidth?: number;
  size?: number;
  min?: number;
  max?: number;
}

function clamp(input: number, min: number, max: number): number {
  if (input < min) return min;
  if (input > max) return max;
  return input;
}

function ProgressCircle({
  value,
  strokeWidth = 1.5,
  size = 18,
  min = 0,
  max = 100,
  style,
  ...restSvgProps
}: ProgressCircleProps) {
  const normalizedValue = clamp(value, min, max);
  const radius = size / 2 - strokeWidth;
  const circumference = 2 * Math.PI * radius;
  const progress = (normalizedValue / max) * circumference;
  const circleProps = {
    cx: size / 2,
    cy: size / 2,
    r: radius,
    fill: 'none',
    strokeWidth,
  };

  return (
    <svg
      role="progressbar"
      viewBox={`0 0 ${size} ${size}`}
      aria-valuenow={normalizedValue}
      aria-valuemin={min}
      aria-valuemax={max}
      style={{ width: size, height: size, ...style }}
      {...restSvgProps}
    >
      <circle {...circleProps} className="stroke-current/25" />
      <circle
        {...circleProps}
        stroke="currentColor"
        strokeDasharray={circumference}
        strokeDashoffset={circumference - progress}
        strokeLinecap="round"
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        className="transition-all"
      />
    </svg>
  );
}

function PageTOCPopoverContent(props: ComponentProps<'div'>) {
  return (
    <CollapsibleContent data-toc-popover-content="" {...props}>
      <div className="flex flex-col px-2 max-h-[50vh]">{props.children}</div>
    </CollapsibleContent>
  );
}
