'use client';

import {
  type ComponentProps,
  createContext,
  Fragment,
  use,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from 'react';
import Link from 'fumadocs-core/link';
import { NavigationMenu as Primitive } from '@base-ui/react/navigation-menu';
import { cn } from '@/utils/cn';
import { type LinkItemType, LinkItem } from '@/layouts/shared';
import { buttonVariants } from '@/components/ui/button';
import { ChevronDown, Languages } from 'lucide-react';
import { useIsScrollTop } from '@/utils/use-is-scroll-top';
import { useHomeLayout } from '..';
import {
  NavbarMenu,
  NavbarMenuContent,
  NavbarMenuLink,
  NavbarMenuTrigger,
  navItemVariants,
} from '../navbar';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { mergeRefs } from '@/utils/merge-refs';
import { useTranslations } from '@fuma-translate/react';

export { navItemVariants };

const MobileNavigationMenuContext = createContext<{
  setOpen: (v: boolean) => void;
} | null>(null);

export function Header(props: ComponentProps<'header'>) {
  const {
    navItems,
    menuItems,
    slots,
    props: { nav },
  } = useHomeLayout();
  const headerRef = useRef<HTMLElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  const t = useTranslations({ note: 'home layout header' });
  const transparentMode = nav?.transparentMode ?? 'none';
  const isTop = useIsScrollTop({ enabled: transparentMode === 'top' }) ?? true;
  const isNavTransparent = transparentMode === 'top' ? isTop : transparentMode === 'always';

  const onClick = useEffectEvent((e: Event) => {
    const element = headerRef.current;
    if (!open || !element) return;
    if (element !== e.target && !element.contains(e.target as HTMLElement)) {
      setOpen(false);
    }
  });

  useEffect(() => {
    window.addEventListener('click', onClick);

    return () => {
      window.removeEventListener('click', onClick);
    };
  }, []);

  const list = (
    <Primitive.List
      // defaults to <ul>, but its children (nav title, link groups, controls) are not <li> —
      // render a <div> for valid list semantics, like the Radix UI variant does with `asChild`
      render={<div />}
      // above the popup, whose surface extends behind the active trigger
      className="relative z-10 flex h-14 w-full mx-auto max-w-(--fd-layout-width) items-center px-4"
    >
      {slots.navTitle && (
        <slots.navTitle className="inline-flex items-center gap-2.5 font-semibold" />
      )}
      {nav?.children}
      <ul className="flex flex-row items-center gap-2 px-6 max-sm:hidden">
        {navItems
          .filter((item) => !isSecondary(item))
          .map((item, i) => (
            <NavigationMenuLinkItem key={i} item={item} className="text-sm" />
          ))}
      </ul>
      <div className="flex flex-row items-center justify-end gap-1.5 flex-1 max-lg:hidden">
        {slots.searchTrigger && (
          <slots.searchTrigger.full
            hideIfDisabled
            className="w-full rounded-full ps-2.5 max-w-[240px]"
          />
        )}
        {slots.themeSwitch && <slots.themeSwitch />}
        {slots.languageSelect && (
          <slots.languageSelect.root>
            <Languages className="size-5" />
          </slots.languageSelect.root>
        )}
        <ul className="flex flex-row gap-2 items-center empty:hidden">
          {navItems.filter(isSecondary).map((item, i) => (
            <NavigationMenuLinkItem
              key={i}
              className={cn(item.type === 'icon' && '-mx-1 first:ms-0 last:me-0')}
              item={item}
            />
          ))}
        </ul>
      </div>
      <div className="flex flex-row items-center ms-auto -me-1.5 lg:hidden">
        {slots.searchTrigger && <slots.searchTrigger.sm hideIfDisabled className="p-2" />}
        <CollapsibleTrigger
          aria-label={t('Toggle Menu', { note: 'aria-label' })}
          className={cn(
            buttonVariants({
              size: 'icon',
              variant: 'ghost',
            }),
          )}
          onPointerEnter={
            nav?.enableHoverToOpen
              ? () => {
                  setOpen(true);
                }
              : undefined
          }
        >
          <ChevronDown className={cn('transition-transform', open && 'rotate-180')} />
        </CollapsibleTrigger>
      </div>
    </Primitive.List>
  );

  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      render={
        <header
          id="nd-nav"
          {...props}
          ref={mergeRefs(headerRef, props.ref)}
          className={cn('sticky h-14 top-0 z-40', props.className)}
        >
          <Primitive.Root
            ref={navRef}
            className={(s) =>
              cn(
                'backdrop-blur-lg border-b transition-[box-shadow,background-color,border-radius]',
                open && 'max-lg:shadow-lg max-lg:rounded-b-2xl',
                (open || !isNavTransparent || s.open) && 'bg-fd-background/80',
              )
            }
          >
            {list}
            <CollapsibleContent className="mx-auto max-w-(--fd-layout-width) lg:hidden">
              <div className="flex flex-col pt-2 p-4 sm:flex-row sm:items-center sm:justify-end">
                <MobileNavigationMenuContext value={useMemo(() => ({ setOpen }), [])}>
                  {menuItems
                    .filter((item) => !isSecondary(item))
                    .map((item, i) => (
                      <MobileNavigationMenuLinkItem key={i} item={item} className="sm:hidden" />
                    ))}
                  <div className="-ms-1.5 flex flex-row items-center gap-2 max-sm:mt-2">
                    {menuItems.filter(isSecondary).map((item, i) => (
                      <MobileNavigationMenuLinkItem
                        key={i}
                        item={item}
                        className={cn(item.type === 'icon' && '-mx-1 first:ms-0')}
                      />
                    ))}
                    <div role="separator" className="flex-1" />
                    {slots.languageSelect && (
                      <slots.languageSelect.root>
                        <Languages className="size-5" />
                        {slots.languageSelect.text && <slots.languageSelect.text />}
                        <ChevronDown className="size-3 text-fd-muted-foreground" />
                      </slots.languageSelect.root>
                    )}
                    {slots.themeSwitch && <slots.themeSwitch />}
                  </div>
                </MobileNavigationMenuContext>
              </div>
            </CollapsibleContent>
            <Primitive.Portal container={navRef}>
              <Primitive.Positioner
                align="start"
                alignOffset={-28}
                sideOffset={4}
                arrowPadding={0}
                collisionAvoidance={{ side: 'none', align: 'shift' }}
                className="h-(--positioner-height) w-(--positioner-width) max-w-(--available-width) transition-[top,left,right] duration-(--duration) ease-(--easing) [--duration:350ms] [--easing:cubic-bezier(0.22,1,0.36,1)] motion-reduce:[--duration:0ms] data-instant:transition-none"
              >
                {/* scales the tab and the panel as one on open & close, without layout */}
                <Primitive.Popup
                  className={cn(
                    'relative h-(--popup-height) w-(--popup-width) origin-(--transform-origin) text-fd-popover-foreground outline-none [--popup-border:color-mix(in_oklab,var(--color-fd-popover-foreground)_12%,var(--color-fd-popover))]',
                    // fades in faster than it scales, so the page doesn't show through the content
                    '[transition:opacity_var(--fade)_ease-out,scale_var(--duration)_var(--easing),width_var(--duration)_var(--easing),height_var(--duration)_var(--easing)] [--fade:90ms] data-starting-style:opacity-0 data-ending-style:opacity-0 data-ending-style:[--fade:150ms]',
                    'motion-safe:data-starting-style:scale-75 motion-safe:data-ending-style:scale-95 motion-safe:data-ending-style:[--duration:150ms]',
                  )}
                >
                  {/* reserves space for the corners around the tab, without it the tab can't join the panel */}
                  <Primitive.Arrow className="bottom-full z-1 w-[calc(var(--anchor-width)+3.25rem)] transition-[left,opacity] duration-(--duration) ease-(--easing) data-uncentered:opacity-0">
                    <div
                      className={cn(
                        'absolute -bottom-px left-6.5 h-[calc(var(--anchor-height)+5px)] w-(--anchor-width) rounded-t-xl border border-b-0 border-(--popup-border) bg-fd-popover transition-[width] duration-(--duration) ease-(--easing)',
                        // concave corners, overlapping the borders of the tab and the panel to join them
                        'before:absolute before:right-full before:bottom-0 before:size-3 before:bg-[radial-gradient(circle_at_0_0,transparent_10.75px,var(--popup-border)_11.25px_11.75px,var(--color-fd-popover)_12.25px)]',
                        'after:absolute after:bottom-0 after:left-full after:size-3 after:bg-[radial-gradient(circle_at_100%_0,transparent_10.75px,var(--popup-border)_11.25px_11.75px,var(--color-fd-popover)_12.25px)]',
                      )}
                    />
                  </Primitive.Arrow>
                  <Primitive.Viewport className="relative size-full overflow-hidden rounded-2xl border border-(--popup-border) bg-fd-popover shadow-lg" />
                </Primitive.Popup>
              </Primitive.Positioner>
            </Primitive.Portal>
          </Primitive.Root>
        </header>
      }
    />
  );
}

function isSecondary(item: LinkItemType): boolean {
  if ('secondary' in item && item.secondary != null) return item.secondary;

  return item.type === 'icon';
}

function NavigationMenuLinkItem({
  item,
  className,
  ...props
}: {
  item: LinkItemType;
  className?: string;
}) {
  if (item.type === 'custom') return item.children;

  if (item.type === 'menu') {
    return (
      <NavbarMenu className={className} {...props}>
        <NavbarMenuTrigger>
          {item.url ? (
            <Link href={item.url} external={item.external}>
              {item.text}
            </Link>
          ) : (
            item.text
          )}
        </NavbarMenuTrigger>
        <NavbarMenuContent
          className={cn(
            item.items.length === 1 && 'md:w-80 md:grid-cols-1 lg:w-80 lg:grid-cols-1',
            // keeps the rows even
            (item.items.length === 2 || item.items.length === 4) && 'lg:w-2xl lg:grid-cols-2',
          )}
        >
          {item.items.map((child, j) => {
            if (child.type === 'custom') return <Fragment key={j}>{child.children}</Fragment>;

            const { banner, ...rest } = child.menu ?? {};
            const icon = banner === undefined && !rest.children && child.icon;

            return (
              <NavbarMenuLink
                key={j}
                href={child.url}
                external={child.external}
                {...rest}
                className={cn(icon && 'flex-row gap-3', rest.className)}
              >
                {rest.children ?? (
                  <>
                    {icon ? (
                      <div className="mt-0.5 shrink-0 text-fd-muted-foreground transition-colors group-hover/link:text-fd-primary group-focus-visible/link:text-fd-primary [&_svg]:size-4">
                        {icon}
                      </div>
                    ) : (
                      banner
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{child.text}</p>
                      <p className="mt-0.5 text-[0.8125rem] leading-snug text-pretty text-fd-muted-foreground empty:hidden">
                        {child.description}
                      </p>
                    </div>
                  </>
                )}
              </NavbarMenuLink>
            );
          })}
        </NavbarMenuContent>
      </NavbarMenu>
    );
  }

  return (
    <Primitive.Item className={cn('list-none', className)} {...props}>
      <Primitive.Link
        render={
          <LinkItem
            item={item}
            aria-label={item.type === 'icon' ? item.label : undefined}
            className={cn(navItemVariants({ variant: item.type }))}
          >
            {item.type === 'icon' ? item.icon : item.text}
          </LinkItem>
        }
      />
    </Primitive.Item>
  );
}

function MobileNavigationMenuLinkItem({
  item,
  ...props
}: {
  item: LinkItemType;
  className?: string;
}) {
  const { setOpen } = use(MobileNavigationMenuContext)!;

  if (item.type === 'custom')
    return <div className={cn('grid', props.className)}>{item.children}</div>;

  if (item.type === 'menu') {
    return (
      <div className={cn('mb-4 flex flex-col', props.className)}>
        <p className="mb-1 text-sm text-fd-muted-foreground">
          {item.url ? (
            <Link href={item.url} external={item.external} onClick={() => setOpen(false)}>
              {item.icon}
              {item.text}
            </Link>
          ) : (
            <>
              {item.icon}
              {item.text}
            </>
          )}
        </p>
        {item.items.map((child, i) => (
          <MobileNavigationMenuLinkItem key={i} item={child} />
        ))}
      </div>
    );
  }

  return (
    <LinkItem
      item={item}
      className={cn(
        {
          main: 'inline-flex items-center gap-2 py-1.5 transition-colors hover:text-fd-muted-foreground data-[active=true]:font-medium data-[active=true]:text-fd-primary [&_svg]:size-4',
          icon: buttonVariants({
            size: 'icon',
            variant: 'ghost',
          }),
          button: buttonVariants({
            variant: 'secondary',
            className: 'gap-1.5 [&_svg]:size-4',
          }),
        }[item.type ?? 'main'],
        props.className,
      )}
      aria-label={item.type === 'icon' ? item.label : undefined}
      onClick={() => setOpen(false)}
    >
      {item.icon}
      {item.type === 'icon' ? undefined : item.text}
    </LinkItem>
  );
}
