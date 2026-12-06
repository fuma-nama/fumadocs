'use client';
import { Check, ChevronsUpDown } from 'lucide-react';
import { type ComponentProps, type ReactNode, useMemo, useState } from 'react';
import Link from 'fumadocs-core/link';
import { usePathname } from 'fumadocs-core/framework';
import { cn } from '@/utils/cn';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { isLayoutTabActive, type LayoutTab } from '../../shared';
import { useTabsGroups, useTreePath } from '@/contexts/tree';

export interface TabDropdownProps extends ComponentProps<'button'> {
  placeholder?: ReactNode;
  tabs: LayoutTab[];
}

export function TabDropdown({ tabs: allTabs, placeholder, className, ...props }: TabDropdownProps) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const path = useTreePath();
  const tabs = useTabsGroups(allTabs).findLast(
    (group) => typeof group.active?.root !== 'string',
  )?.options;
  const selectedIdx = useMemo(() => {
    return tabs?.findLastIndex((item) => isLayoutTabActive(item, path, pathname)) ?? -1;
  }, [tabs, path, pathname]);
  if (!tabs) return;

  const onClick = () => {
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      {(selectedIdx !== -1 || placeholder) && (
        <PopoverTrigger
          className={cn(
            'flex items-center gap-2 rounded-xl overflow-hidden p-1.5 border shadow-sm text-sm text-start transition-colors hover:bg-fd-accent hover:text-fd-accent-foreground data-[popup-open]:bg-fd-accent data-[popup-open]:text-fd-accent-foreground',
            className,
          )}
          {...props}
        >
          <span className="grid w-full min-w-0">
            {placeholder && <span {...labelProps(-1, selectedIdx)}>{placeholder}</span>}
            {tabs.map((tab, i) => (
              // the url of a tab is the page it projects to, it changes with the current page
              <span key={i} {...labelProps(i, selectedIdx)}>
                <div className="size-4.5 shrink-0 empty:hidden">{tab.icon}</div>
                <p className="font-medium">{tab.title}</p>
              </span>
            ))}
          </span>

          <ChevronsUpDown className="shrink-0 ms-auto size-4 text-fd-muted-foreground" />
        </PopoverTrigger>
      )}
      <PopoverContent
        align="start"
        className="flex flex-col gap-1 max-w-svw p-1 fd-scroll-container"
      >
        {tabs.map((item, i) => {
          const isActive = i === selectedIdx;
          if (!isActive && item.unlisted) return;

          return (
            <Link
              key={item.url}
              href={item.url}
              onClick={onClick}
              {...item.props}
              className={cn(
                'flex items-center gap-1.5 rounded-lg p-1.5 hover:bg-fd-accent hover:text-fd-accent-foreground',
                item.props?.className,
              )}
            >
              <div className="shrink-0 mb-auto size-4.5 empty:hidden">{item.icon}</div>
              <div>
                <p className="text-sm font-medium leading-none">{item.title}</p>
                <p className="text-[0.8125rem] text-fd-muted-foreground mt-1 empty:hidden">
                  {item.description}
                </p>
              </div>

              <Check
                className={cn(
                  'shrink-0 ms-auto size-3.5 text-fd-primary',
                  !isActive && 'invisible',
                )}
              />
            </Link>
          );
        })}
      </PopoverContent>
    </Popover>
  );
}

/** every label stays mounted, the current one slides in the direction of its order */
function labelProps(index: number, current: number): ComponentProps<'span'> {
  return {
    'aria-hidden': index !== current || undefined,
    className: cn(
      'col-start-1 row-start-1 flex min-w-0 overflow-hidden items-center text-nowrap gap-1.5 transition-[translate,opacity] duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1),cubic-bezier(0.25,0.1,0.35,1)] motion-reduce:transition-none',
      index !== current && 'opacity-0',
      index < current && '-translate-y-full',
      index > current && 'translate-y-full',
    ),
  };
}
