'use client';
import { cn } from '@/utils/cn';
import { type ComponentProps, createContext, type FC, use } from 'react';
import { type DocsLayoutProps } from '.';
import { useIsScrollTop } from '@/utils/use-is-scroll-top';
import { type LinkItemType } from '@/layouts/shared';
import {
  baseSlots,
  type BaseSlots,
  type BaseSlotsProps,
  type LayoutTab,
  useLinkItems,
} from '../shared';
import { AIChatPanel, AIChatTrigger, SkipToContent } from '../shared/client';
import { TreeContextProvider } from '@/contexts/tree';
import { Container } from './slots/container';
import {
  Sidebar,
  SidebarCollapseTrigger,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
  type SidebarProps,
  type SidebarProviderProps,
} from './slots/sidebar';
import { Header } from './slots/header';

export interface DocsSlots extends BaseSlots {
  container: FC<ComponentProps<'div'>>;
  header: FC<ComponentProps<'header'>>;
  sidebar: {
    provider: FC<SidebarProviderProps>;
    root: FC<SidebarProps>;
    trigger: FC<ComponentProps<'button'>>;
    collapseTrigger: FC<ComponentProps<'button'>>;
    useSidebar: () => { collapsed: boolean; open: boolean; setOpen: (V: boolean) => void };
  };
}

const { useBaseSlots } = baseSlots({
  useProps() {
    return useNotebookLayout().props;
  },
});

interface SlotsProps extends BaseSlotsProps<DocsLayoutProps> {
  sidebar: SidebarProps;
  tabMode: NonNullable<DocsLayoutProps['tabMode']>;
  tabs: LayoutTab[];
  aiChat?: DocsLayoutProps['aiChat'];
}

const LayoutContext = createContext<{
  props: SlotsProps;
  isNavTransparent: boolean;
  navItems: LinkItemType[];
  menuItems: LinkItemType[];
  slots: DocsSlots;
} | null>(null);

export function useNotebookLayout() {
  const context = use(LayoutContext);
  if (!context)
    throw new Error(
      'Please use <DocsPage /> (`fumadocs-ui/layouts/notebook/page`) under <DocsLayout /> (`fumadocs-ui/layouts/notebook`).',
    );
  return context;
}

export function LayoutBody(
  props: Omit<DocsLayoutProps, 'tabs'> & {
    tabs: LayoutTab[];
  },
) {
  const {
    nav: { enabled: navEnabled = true, transparentMode: navTransparentMode = 'none' } = {},
    sidebar: { defaultOpenLevel, prefetch, ...sidebarProps } = {},
    slots: defaultSlots,
    tabMode = 'sidebar',
    tabs,
    tree,
    containerProps,
    aiChat,
    children,
  } = props;
  const isTop = useIsScrollTop({ enabled: navTransparentMode === 'top' }) ?? true;
  const isNavTransparent = navTransparentMode === 'top' ? isTop : navTransparentMode === 'always';
  const { baseSlots, baseProps } = useBaseSlots(props);
  const linkItems = useLinkItems(props);
  const slots: DocsSlots = {
    ...baseSlots,
    header: defaultSlots?.header ?? Header,
    container: defaultSlots?.container ?? Container,
    sidebar: defaultSlots?.sidebar ?? {
      provider: SidebarProvider,
      root: Sidebar,
      trigger: SidebarTrigger,
      collapseTrigger: SidebarCollapseTrigger,
      useSidebar,
    },
  };

  return (
    <TreeContextProvider tree={tree}>
      <LayoutContext
        value={{
          props: {
            tabs,
            tabMode,
            sidebar: sidebarProps,
            aiChat,
            ...baseProps,
          },
          isNavTransparent,
          slots,
          ...linkItems,
        }}
      >
        <slots.sidebar.provider
          defaultOpenLevel={defaultOpenLevel}
          prefetch={prefetch}
          collapsible={sidebarProps.collapsible}
        >
          <slots.container
            {...containerProps}
            className={cn(
              // Reserve the default sidebar's width before its markup streams in.
              slots.sidebar.root === Sidebar && 'md:[--fd-sidebar-width:268px]',
              containerProps?.className,
            )}
          >
            <SkipToContent />
            {navEnabled && <slots.header />}
            <slots.sidebar.root {...sidebarProps} />
            {children}
            {aiChat?.panel && (
              <AIChatPanel
                open={aiChat.open}
                className="[grid-area:toc] justify-self-end xl:sticky xl:max-w-full xl:top-(--fd-docs-row-3) xl:h-[calc(var(--fd-docs-height)-var(--fd-docs-row-3))] xl:border-s"
              >
                {aiChat.panel}
              </AIChatPanel>
            )}
            {aiChat?.trigger && <AIChatTrigger {...aiChat} />}
          </slots.container>
        </slots.sidebar.provider>
      </LayoutContext>
    </TreeContextProvider>
  );
}
