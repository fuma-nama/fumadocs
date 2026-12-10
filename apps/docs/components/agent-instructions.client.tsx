'use client';
import { Check, Copy } from 'lucide-react';
import { buttonVariants } from 'fumadocs-ui/components/ui/button';
import { useCopyButton } from 'fumadocs-ui/utils/use-copy-button';
import { cn } from '@/lib/cn';

export function CopyButton({ name, text }: { name: string; text: string }) {
  const [checked, onClick] = useCopyButton(() => navigator.clipboard.writeText(text));

  return (
    <button
      type="button"
      aria-label={checked ? 'Copied' : `Copy ${name}`}
      onClick={onClick}
      className={cn(
        buttonVariants({ variant: 'ghost', size: 'icon-xs' }),
        // the icon sits on the gutter of the card
        '-my-0.5 -me-1.25 p-1.25 text-fd-muted-foreground [&_svg]:size-3.5',
      )}
    >
      {checked ? <Check aria-hidden /> : <Copy aria-hidden />}
    </button>
  );
}
