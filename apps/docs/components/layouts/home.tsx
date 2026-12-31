import type { ReactNode } from 'react';
import { HomeLayout } from 'fumadocs-ui/layouts/home';
import Image from 'next/image';
import {
  Book,
  ComponentIcon,
  HistoryIcon,
  Pencil,
  PlusIcon,
  Server,
  TerminalIcon,
} from 'lucide-react';
import { baseOptions, linkItems } from '@/components/layouts/shared';
import Preview from '@/public/banner.png';

/** the home layout shared by the landing page, blog, showcase and changelog */
export function SiteHomeLayout(props: { className?: string; children: ReactNode }) {
  return (
    <HomeLayout
      {...baseOptions()}
      // its pages are English only
      slots={{ languageSelect: false }}
      links={[
        {
          type: 'menu',
          on: 'menu',
          text: 'Documentation',
          items: [
            {
              text: 'Getting Started',
              url: '/docs',
              icon: <Book />,
            },
            {
              text: 'Components',
              url: '/docs/ui/components',
              icon: <ComponentIcon />,
            },
            {
              text: 'Changelog',
              url: '/changelog',
              icon: <HistoryIcon />,
            },
          ],
        },
        {
          type: 'menu',
          on: 'nav',
          text: 'Documentation',
          url: '/docs',
          items: [
            {
              text: 'Getting Started',
              description: 'Learn to use Fumadocs on your docs site.',
              url: '/docs',
              menu: {
                className: 'max-lg:md:col-span-2 lg:row-span-3',
                banner: (
                  <Image
                    src={Preview}
                    alt=""
                    placeholder="blur"
                    className="w-full rounded-md object-cover object-top max-lg:h-32"
                  />
                ),
              },
            },
            {
              text: 'Components',
              description: 'Interactive blocks for your docs.',
              url: '/docs/ui/components',
              icon: <ComponentIcon />,
            },
            {
              text: 'Markdown',
              description: 'The writing format of Fumadocs.',
              url: '/docs/markdown',
              icon: <Pencil />,
            },
            {
              text: 'OpenAPI',
              description: 'Interactive playgrounds for your APIs.',
              url: '/docs/openapi',
              icon: <Server />,
            },
            {
              text: 'Manual Installation',
              description: 'Set up in your existing React.js app.',
              url: '/docs/manual-installation',
              icon: <PlusIcon />,
            },
            {
              text: 'Changelog',
              description: 'The latest releases of Fumadocs.',
              url: '/changelog',
              icon: <HistoryIcon />,
            },
            {
              text: 'CLI',
              description: 'Install and customize components.',
              url: '/docs/cli',
              icon: <TerminalIcon />,
            },
          ],
        },
        ...linkItems,
      ]}
      {...props}
    />
  );
}
