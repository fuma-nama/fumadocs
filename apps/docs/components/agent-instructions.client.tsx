'use client';
import { Check, Copy } from 'lucide-react';
import { buttonVariants } from 'fumadocs-ui/components/ui/button';
import { useCopyButton } from 'fumadocs-ui/utils/use-copy-button';

export function CopyButton({ text }: { text: string }) {
  const [checked, onClick] = useCopyButton(() => navigator.clipboard.writeText(text));

  return (
    <button
      type="button"
      onClick={onClick}
      className={buttonVariants({
        variant: 'secondary',
        size: 'sm',
        className: 'not-prose gap-2 [&_svg]:size-3.5 [&_svg]:text-fd-muted-foreground',
      })}
    >
      {checked ? <Check aria-hidden /> : <Copy aria-hidden />}
      {checked ? 'Copied' : 'Copy Prompt'}
    </button>
  );
}
