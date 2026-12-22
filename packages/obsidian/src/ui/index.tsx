import { CircleCheck, CircleX, Info, TriangleAlert } from './icons';
import type { ComponentProps } from 'react';
import { cn } from 'cn';

interface CalloutProps extends ComponentProps<'div'> {
  /**
   * @defaultValue info
   */
  type?: 'info' | 'warn' | 'error' | 'success' | 'warning';
}

const iconClass = 'size-5 -me-0.5 fill-(--callout-color) text-fd-card';

// complete class names, so that Tailwind CSS keeps the theme colors in the output
const colors: Partial<Record<string, string>> = {
  info: '[--callout-color:var(--color-fd-info)]',
  warning: '[--callout-color:var(--color-fd-warning)]',
  error: '[--callout-color:var(--color-fd-error)]',
  success: '[--callout-color:var(--color-fd-success)]',
};

export function ObsidianCallout({ className, type = 'info', ...props }: CalloutProps) {
  if (type === 'warn') type = 'warning';
  if ((type as unknown) === 'tip') type = 'info';

  return (
    <div
      className={cn(
        'flex gap-2 my-4 rounded-xl border bg-fd-card p-3 ps-1 text-sm text-fd-card-foreground shadow-md',
        colors[type] ?? '[--callout-color:var(--color-fd-muted)]',
        className,
      )}
      {...props}
    >
      <div role="none" className="w-0.5 bg-(--callout-color)/50 rounded-sm" />
      {
        {
          info: <Info className={iconClass} />,
          warning: <TriangleAlert className={iconClass} />,
          error: <CircleX className={iconClass} />,
          success: <CircleCheck className={iconClass} />,
        }[type]
      }
      <div className="flex flex-col gap-2 min-w-0 flex-1">{props.children}</div>
    </div>
  );
}

export function ObsidianCalloutTitle(props: ComponentProps<'p'>) {
  return (
    <div {...props} className={cn('font-medium prose-no-margin empty:hidden', props.className)}>
      {props.children}
    </div>
  );
}

export function ObsidianCalloutBody(props: ComponentProps<'div'>) {
  return (
    <div
      {...props}
      className={cn('text-fd-muted-foreground prose-no-margin empty:hidden', props.className)}
    >
      {props.children}
    </div>
  );
}
