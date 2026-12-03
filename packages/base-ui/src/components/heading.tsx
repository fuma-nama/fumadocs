'use client';
import { Check, LinkIcon } from 'lucide-react';
import type { ComponentPropsWithoutRef } from 'react';
import { cn } from '@/utils/cn';
import { buttonVariants } from './ui/button';
import { useCopyButton } from '@/utils/use-copy-button';
import { useTranslations } from '@fuma-translate/react';
import { writeClipboardText } from '@/utils/clipboard';

type Types = 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
type HeadingProps<T extends Types> = Omit<ComponentPropsWithoutRef<T>, 'as'> & {
  as?: T;
};

export function Heading<T extends Types = 'h1'>({ as, ...props }: HeadingProps<T>) {
  const As = as ?? 'h1';
  const t = useTranslations({ note: 'heading anchor' });
  const [isChecked, onCopy] = useCopyButton(() => {
    if (!props.id) return;

    const url = new URL(window.location.href);
    url.hash = props.id;
    return writeClipboardText(url.href);
  });

  if (!props.id) return <As {...props} />;

  return (
    <As
      {...props}
      className={cn('group flex scroll-m-28 flex-row items-center gap-1', props.className)}
    >
      <div className="absolute">
        <button
          aria-label={t('Copy Anchor Link', { note: 'aria-label' })}
          className={cn(
            buttonVariants({
              variant: 'ghost',
              size: 'icon-xs',
            }),
            'not-prose -ml-6 shrink-0 cursor-pointer text-fd-muted-foreground opacity-0 transition-opacity hover:bg-transparent group-hover:opacity-100',
          )}
          onClick={onCopy}
        >
          {isChecked ? <Check /> : <LinkIcon />}
        </button>
      </div>
      <a data-card="" href={`#${props.id}`}>
        {props.children}
      </a>
    </As>
  );
}
