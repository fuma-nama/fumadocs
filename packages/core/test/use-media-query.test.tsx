// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { act, createContext, type ReactNode, Suspense, use } from 'react';
import { renderToString } from 'react-dom/server';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { useMediaQuery } from '@/utils/use-media-query';

const IsMobileContext = createContext<boolean | null>(null);

function IsMobileProvider({ children }: { children: ReactNode }) {
  return <IsMobileContext value={useMediaQuery('(width < 768px)')}>{children}</IsMobileContext>;
}

function IsMobile() {
  return <output>{String(use(IsMobileContext))}</output>;
}

function Article({ content }: { content: string | Promise<string> }) {
  return <article>{typeof content === 'string' ? content : use(content)}</article>;
}

function Page({ content }: { content: string | Promise<string> }) {
  return (
    <IsMobileProvider>
      <IsMobile />
      <main>
        <Suspense fallback={<p>Loading</p>}>
          <Article content={content} />
        </Suspense>
      </main>
    </IsMobileProvider>
  );
}

test('keeps the server HTML of a Suspense boundary that is still hydrating when the query matches', async () => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true);
  window.matchMedia = (query) =>
    Object.assign(new EventTarget(), { matches: true, media: query }) as MediaQueryList;

  const container = document.createElement('div');
  container.innerHTML = renderToString(<Page content="Hello" />);
  const article = container.querySelector('article');
  const content = Promise.withResolvers<string>();

  await act(() => hydrateRoot(container, <Page content={content.promise} />));
  expect(container.querySelector('article')).toBe(article);

  await act(() => content.resolve('Hello'));
  expect(container.querySelector('article')).toBe(article);
  expect(container.querySelector('output')?.textContent).toBe('true');
});

test('returns null in the same render that disables it', async () => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true);
  window.matchMedia = (query) =>
    Object.assign(new EventTarget(), { matches: true, media: query }) as MediaQueryList;
  const whileDisabled: (boolean | null)[] = [];

  function Probe({ disabled }: { disabled: boolean }) {
    const matches = useMediaQuery('(width < 768px)', disabled);
    if (disabled) whileDisabled.push(matches);
    return null;
  }

  const root = createRoot(document.createElement('div'));
  await act(() => root.render(<Probe disabled={false} />));
  await act(() => root.render(<Probe disabled />));

  expect(whileDisabled.length).toBeGreaterThan(0);
  expect(whileDisabled.every((matches) => matches === null)).toBe(true);
  root.unmount();
});
