'use client';
import { HomeLayout, type HomeLayoutProps } from 'fumadocs-ui/layouts/home';
import type { LinkItemType } from 'fumadocs-ui/layouts/shared';
import { Book, ComponentIcon } from 'lucide-react';
import { use } from 'react';
import { getLayoutOptions, type PreviewProps } from './demo';
import { PreviewContent } from './page';

const base = '/story/home';

const menu: LinkItemType = {
  type: 'menu',
  text: 'Documentation',
  items: [
    {
      text: 'Getting Started',
      description: 'Learn to use Fumadocs on your docs site.',
      url: 'https://fumadocs.dev/docs',
      icon: <Book />,
      external: true,
    },
    {
      text: 'Components',
      description: 'Add interactive experience to your docs.',
      url: 'https://fumadocs.dev/docs/ui/components',
      icon: <ComponentIcon />,
      external: true,
    },
  ],
};

export interface HomeLayoutPreviewProps extends PreviewProps {
  nav?: PreviewProps['nav'] & Pick<NonNullable<HomeLayoutProps['nav']>, 'enableHoverToOpen'>;
}

export function HomeLayoutPreview(props: HomeLayoutPreviewProps) {
  const options = getLayoutOptions(base, props);

  return (
    <HomeLayout {...options} links={[menu, ...options.links]}>
      {use(PreviewContent)}
    </HomeLayout>
  );
}
