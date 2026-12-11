import type * as PageTree from 'fumadocs-core/page-tree';
import { type HTMLAttributes, useMemo } from 'react';
import type { SidebarProps, SidebarProviderProps } from './slots/sidebar';
import {
  type AIChatOptions,
  type GetLayoutTabsOptions,
  type LayoutTab,
  type NavOptions,
  type BaseLayoutProps,
  getLayoutTabs,
} from '@/layouts/shared';
import { type DocsSlots, LayoutBody } from './client';

export interface DocsLayoutProps extends Omit<BaseLayoutProps, 'nav'> {
  tree: PageTree.Root;
  tabs?: LayoutTab[] | GetLayoutTabsOptions | false;
  tabMode?: 'sidebar' | 'navbar';
  sidebar?: SidebarProps & SidebarProviderProps;
  nav?: NavOptions & { mode?: 'top' | 'auto' };
  containerProps?: HTMLAttributes<HTMLDivElement>;
  aiChat?: AIChatOptions;
  slots?: Partial<DocsSlots>;
}

export function DocsLayout({ tree, children, tabs, ...props }: DocsLayoutProps) {
  const resolvedTabs = useMemo(() => {
    if (Array.isArray(tabs)) {
      return tabs;
    }
    if (typeof tabs === 'object') {
      return getLayoutTabs(tree, tabs);
    }
    if (tabs !== false) {
      return getLayoutTabs(tree);
    }
    return [];
  }, [tabs, tree]);

  return (
    <LayoutBody tree={tree} tabs={resolvedTabs} {...props}>
      {children}
    </LayoutBody>
  );
}

export { useNotebookLayout, type DocsSlots } from './client';
