import type { Metadata } from 'next';
import { HomePage, content } from '@/components/home-page';
import { appName } from '@/lib/shared';

export const metadata: Metadata = {
  title: appName,
  description: content.description,
};

export default function Page() {
  return <HomePage />;
}
