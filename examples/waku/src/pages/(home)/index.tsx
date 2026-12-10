import { HomePage, content } from '@/components/home-page';
import { appName } from '@/lib/shared';

export default function Home() {
  return (
    <>
      <title>{appName}</title>
      <meta name="description" content={content.description} />
      <HomePage />
    </>
  );
}

export async function getConfig() {
  return {
    render: 'static',
  };
}
