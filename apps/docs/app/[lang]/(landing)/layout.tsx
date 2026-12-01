import { Noto_Serif_Display } from 'next/font/google';
import { SiteHomeLayout } from '@/components/layouts/home';
import { i18n } from '@/lib/i18n';
import { notFound } from 'next/navigation';
import './landing.css';

const headline = Noto_Serif_Display({
  weight: '600',
  style: ['normal', 'italic'],
  subsets: ['latin'],
  variable: '--font-headline',
});

export default async function Layout({ params, children }: LayoutProps<'/[lang]'>) {
  if ((await params).lang !== i18n.defaultLanguage) notFound();
  return (
    // the navbar's content edge on the grid's: its own 16px padding outside it
    <SiteHomeLayout
      className={`landing overflow-x-clip selection:bg-orange selection:text-on-orange [--fd-layout-width:calc(min(100vw-2*var(--gutter),var(--max))+32px)] ${headline.variable}`}
    >
      {children}
    </SiteHomeLayout>
  );
}

/** English only, unlike the docs */
export function generateStaticParams() {
  return [{ lang: i18n.defaultLanguage }];
}
