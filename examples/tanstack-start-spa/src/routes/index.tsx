import { createFileRoute } from '@tanstack/react-router';
import { HomeLayout } from 'fumadocs-ui/layouts/home';
import { HomePage, content } from '@/components/home-page';
import { baseOptions } from '@/lib/layout.shared';
import { appName } from '@/lib/shared';

export const Route = createFileRoute('/')({
  component: Home,
  head: () => ({
    meta: [{ title: appName }, { name: 'description', content: content.description }],
  }),
});

function Home() {
  return (
    <HomeLayout {...baseOptions()}>
      <HomePage />
    </HomeLayout>
  );
}
