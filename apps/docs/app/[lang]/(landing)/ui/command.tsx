'use client';
import { Check, Copy } from 'lucide-react';
import { useCopyButton } from 'fumadocs-ui/utils/use-copy-button';
import { cn } from '@/lib/cn';
import { plate, Plate, type PlateProps, plateRoot } from './story';

/**
 * The plate lies on the sheet it copies to, drawn by the fine pen in the second tone where the page's
 * light casts it. Pressed, the plate goes down onto the sheet; copied, the sheet prints solid.
 */
export function Command({ command, tone }: { command: string } & Pick<PlateProps, 'tone'>) {
  const [checked, onClick] = useCopyButton(() => navigator.clipboard.writeText(command));
  const Icon = checked ? Check : Copy;

  return (
    <button
      type="button"
      aria-label={checked ? 'Copied' : `Copy ${command}`}
      onClick={onClick}
      className={cn(
        plateRoot(),
        plate.ring,
        'pe-[calc(var(--light-x)*6px)] pb-[calc(var(--light-y)*6px)]',
      )}
    >
      <span
        aria-hidden
        className="absolute start-[calc(var(--light-x)*6px)] top-[calc(var(--light-y)*6px)] -z-1 h-7 w-[calc(100%-var(--light-x)*6px)] rounded-[1.5px] border-(length:--rule) border-ink/45"
      >
        <span
          className={cn(
            'absolute inset-0 bg-ink/45 transition-opacity duration-200 motion-reduce:transition-none',
            !checked && 'opacity-0',
          )}
        />
      </span>
      <Plate
        tone={tone}
        className="group-hover/plate:-translate-x-[calc(var(--light-x)*1.5px)] group-hover/plate:-translate-y-[calc(var(--light-y)*1.5px)] group-active/plate:translate-x-[calc(var(--light-x)*6px)] group-active/plate:translate-y-[calc(var(--light-y)*6px)]"
      >
        <code className={plate.code}>{command}</code>
        <Icon aria-hidden strokeWidth={2} className="size-3.5 shrink-0" />
      </Plate>
    </button>
  );
}
