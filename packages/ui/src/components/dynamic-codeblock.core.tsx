'use client';
import { CodeBlock, type CodeBlockProps, Pre } from '@/components/codeblock';
import type { Highlighter } from 'fumadocs-core/highlight';
import { type Components, toJsx } from 'fumadocs-core/utils/hast-to-jsx';
import { cn } from '@/utils/cn';
import { type ComponentProps, createContext, type FC, Fragment, Suspense, use } from 'react';

export interface DynamicCodeblockProps {
  highlighter: Highlighter;
  lang: string;
  code: string;
  /**
   * Extra props for the underlying `<CodeBlock />` component.
   *
   * Ignored if you defined your own `pre` component in `components`.
   */
  codeblock?: CodeBlockProps;
  /**
   * Wrap in React `<Suspense />` and provide a fallback.
   *
   * @defaultValue true
   */
  wrapInSuspense?: boolean;
  /** Components to render the highlighted code with. */
  components?: Partial<Components>;
}

const PropsContext = createContext<CodeBlockProps | undefined>(undefined);

function DefaultPre(props: ComponentProps<'pre'>) {
  const extraProps = use(PropsContext);

  return (
    <CodeBlock
      {...props}
      {...extraProps}
      className={cn('my-0', props.className, extraProps?.className)}
    >
      <Pre>{props.children}</Pre>
    </CodeBlock>
  );
}

/**
 * Create a code block that highlights with your own highlighter.
 */
export function createDynamicCodeBlock({ highlighter }: { highlighter: Highlighter }) {
  return (props: Omit<DynamicCodeblockProps, 'highlighter'>) => (
    <DynamicCodeBlock highlighter={highlighter} {...props} />
  );
}

export function DynamicCodeBlock({
  highlighter,
  lang,
  code,
  codeblock,
  wrapInSuspense = true,
  components: customComponents,
}: DynamicCodeblockProps) {
  const components = { pre: DefaultPre, ...customComponents };
  let node = (
    <Highlighted highlighter={highlighter} lang={lang} code={code} components={components} />
  );
  // only loading suspends, React keeps the fallback of large boundaries in server HTML
  if (wrapInSuspense && highlighter.loadLanguage) {
    node = (
      <Suspense fallback={<Placeholder code={code} components={components} />}>{node}</Suspense>
    );
  }

  return <PropsContext value={codeblock}>{node}</PropsContext>;
}

/** whether each language could be loaded */
const languages = new WeakMap<Highlighter, Map<string, Promise<boolean>>>();

function Highlighted({
  highlighter,
  lang,
  code,
  components,
}: {
  highlighter: Highlighter;
  lang: string;
  code: string;
  components: Partial<Components>;
}) {
  if (highlighter.loadLanguage) {
    let loading = languages.get(highlighter);
    if (!loading) languages.set(highlighter, (loading = new Map()));
    let promise = loading.get(lang);
    if (!promise) {
      promise = highlighter.loadLanguage(lang).then(
        () => true,
        (error) => {
          console.error(`can't highlight \`${lang}\`:`, error);
          return false;
        },
      );
      loading.set(lang, promise);
    }
    // like a CSP that blocks WebAssembly, the code is still readable
    if (!use(promise)) return <Placeholder code={code} components={components} />;
  }

  return toJsx(highlighter.codeToHast(code, { lang }), { components });
}

function Placeholder({ code, components }: { code: string; components: Partial<Components> }) {
  const { pre: Pre = 'pre', code: Code = 'code' } = components as Record<string, FC>;

  return (
    <Pre>
      <Code>
        {code.split('\n').map((line, i) => (
          <Fragment key={i}>
            {i > 0 && '\n'}
            <span className="line">{line}</span>
          </Fragment>
        ))}
      </Code>
    </Pre>
  );
}
