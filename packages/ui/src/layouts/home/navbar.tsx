'use client';
import type { ComponentProps } from 'react';
import Link, { type LinkProps } from 'fumadocs-core/link';
import { NavigationMenu as Primitive } from '@base-ui/react/navigation-menu';
import { cn } from '@/utils/cn';
import { buttonVariants } from '@/components/ui/button';
import { cva } from 'class-variance-authority';

export const navItemVariants = cva('[&_svg]:size-4', {
  variants: {
    variant: {
      main: 'inline-flex items-center gap-1 p-2 text-fd-muted-foreground transition-colors hover:text-fd-accent-foreground data-[active=true]:text-fd-primary',
      button: buttonVariants({
        variant: 'secondary',
        className: 'gap-1.5',
      }),
      icon: buttonVariants({
        variant: 'ghost',
        size: 'icon',
      }),
    },
  },
  defaultVariants: {
    variant: 'main',
  },
});

export function NavbarMenu({
  className,
  children,
  ...props
}: ComponentProps<typeof Primitive.Item>) {
  return (
    <Primitive.Item
      className={(s) => cn('list-none', typeof className === 'function' ? className(s) : className)}
      {...props}
    >
      {children}
    </Primitive.Item>
  );
}

export function NavbarMenuContent({
  className,
  ...props
}: ComponentProps<typeof Primitive.Content>) {
  return (
    <Primitive.Content
      {...props}
      className={(s) =>
        cn(
          'grid w-80 max-w-(--available-width) max-h-(--available-height) grid-cols-1 gap-1 overflow-y-auto p-2 md:w-xl md:grid-cols-2 lg:w-4xl lg:grid-cols-3',
          'transition-[opacity,translate] duration-(--duration) ease-(--easing)',
          // it must have an exit transition, or it unmounts before the popup finishes closing
          'data-activation-direction:data-starting-style:opacity-0 data-ending-style:opacity-0 data-ending-style:[--duration:150ms]',
          'data-[activation-direction=left]:[--shift:-2rem] data-[activation-direction=right]:[--shift:2rem] motion-safe:data-starting-style:translate-x-(--shift) motion-safe:data-ending-style:-translate-x-(--shift)',
          typeof className === 'function' ? className(s) : className,
        )
      }
    />
  );
}

export function NavbarMenuTrigger({
  className,
  children,
  ...props
}: ComponentProps<typeof Primitive.Trigger>) {
  return (
    <Primitive.Trigger
      {...props}
      className={(s) =>
        cn(
          navItemVariants(),
          '-mx-1 rounded-xl px-3 py-1 text-sm data-popup-open:text-fd-popover-foreground',
          typeof className === 'function' ? className(s) : className,
        )
      }
    >
      {children}
    </Primitive.Trigger>
  );
}

export function NavbarMenuLink(props: LinkProps) {
  return (
    <Primitive.Link
      render={
        <Link
          {...props}
          className={cn(
            'group/link flex flex-col gap-2 rounded-lg p-2.5 outline-none transition-colors hover:bg-fd-accent/50 focus-visible:bg-fd-accent/50',
            props.className,
          )}
        >
          {props.children}
        </Link>
      }
    />
  );
}
