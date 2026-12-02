'use client';
import { Check, Copy } from 'lucide-react';
import { useCopyButton } from 'fumadocs-ui/utils/use-copy-button';

export function Command({ command }: { command: string }) {
  const [checked, onClick] = useCopyButton(() => navigator.clipboard.writeText(command));
  const Icon = checked ? Check : Copy;

  return (
    <span className="inline-flex items-center gap-2.5">
      <button
        type="button"
        aria-label={checked ? 'Copied' : 'Copy command'}
        onClick={onClick}
        className="inline-flex h-6 w-9 cursor-pointer items-center justify-center rounded-full bg-orange text-on-orange focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-orange"
      >
        <Icon aria-hidden className="size-3.5" />
      </button>
      <code>{command}</code>
    </span>
  );
}
