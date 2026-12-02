'use client';
import { Check, Copy } from 'lucide-react';
import { useCopyButton } from 'fumadocs-ui/utils/use-copy-button';
import { command } from '../../content';

export function Command() {
  const [checked, onClick] = useCopyButton(() => navigator.clipboard.writeText(command));
  const Icon = checked ? Check : Copy;

  return (
    <p>
      <code className="font-mono text-[0.92em] font-medium">{command}</code>
      <button
        type="button"
        aria-label={checked ? 'Copied' : 'Copy command'}
        onClick={onClick}
        className="-my-1 ms-1.5 inline-flex size-6 items-center justify-center rounded-md align-middle text-ink-muted transition-colors hover:bg-ink/8 hover:text-ink focus-visible:outline-2 focus-visible:outline-orange"
      >
        <Icon aria-hidden className="size-3.5" />
      </button>
    </p>
  );
}
