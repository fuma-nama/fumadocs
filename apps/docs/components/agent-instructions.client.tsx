'use client';
import { Check, Copy } from 'lucide-react';
import { useCopyButton } from 'fumadocs-ui/utils/use-copy-button';

/** a terminal command, click to copy */
export function CopyCommand({ command }: { command: string }) {
  const [checked, onClick] = useCopyButton(() => navigator.clipboard.writeText(command));
  const Icon = checked ? Check : Copy;

  return (
    <button
      type="button"
      aria-label={`${checked ? 'Copied' : 'Copy'} ${command}`}
      onClick={onClick}
      className="flex max-w-full items-center gap-3 rounded-md border bg-fd-background py-[5px] ps-3 pe-2.5 font-mono text-[0.8125rem] leading-5 transition-colors hover:bg-fd-accent hover:text-fd-accent-foreground focus-visible:ring-2 focus-visible:ring-fd-ring focus-visible:outline-hidden max-sm:w-full max-sm:justify-between max-sm:text-xs"
    >
      <span className="truncate">{command}</span>
      <Icon aria-hidden className="size-3.5 shrink-0 text-fd-muted-foreground" />
    </button>
  );
}
