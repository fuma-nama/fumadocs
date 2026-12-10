import type { Route } from './+types/home';
import { HomeLayout } from 'fumadocs-ui/layouts/home';
import { HomePage, content } from '@/components/home-page';
import { baseOptions } from '@/lib/layout.shared';
import { appName } from '@/lib/shared';

export function meta({}: Route.MetaArgs) {
  return [{ title: appName }, { name: 'description', content: content.description }];
}

export default function Home() {
  return (
    <HomeLayout {...baseOptions()}>
      <HomePage />
    </HomeLayout>
  );
}
