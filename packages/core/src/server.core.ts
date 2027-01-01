import { AsyncLocalStorage } from 'node:async_hooks';
import { isValidElement, type ElementType, type ReactElement, type ReactNode } from 'react';
import { markdownTable } from '@/mdx-plugins/stringifier';
import { toHtmlTag } from '../../shared/code-output';

/**
 * Render React trees (RSC / SSR) into Markdown.
 *
 * A tree renders for a target: `markdown` is the document for agents, `search` the text of search records, which has
 * the text of links, no images or code blocks, and components without a Markdown form as HTML tags.
 *
 * Calling `asMarkdown()` is the opt-in: components that never call it during their render are kept as JSX syntax
 * (`<Card title="...">children</Card>`) rather than converted HTML, and so are client components, which never execute
 * on the server. Host elements returned by an opted-in component are converted with a basic HTML to Markdown table.
 *
 * ```tsx
 * function Callout({ title, children }) {
 *   if (asMarkdown()) return md.linePrefix("> ")`**${title}**\n${children}`;
 *
 *   return <div>...</div>;
 * }
 * ```
 */

type Props = Record<string, unknown> & { children?: ReactNode };
export type Component = (props: unknown) => ReactNode | Promise<ReactNode>;
export type Invoker = (component: Component, props: unknown) => ReactNode | Promise<ReactNode>;

/** what a tree renders into Markdown for */
export type MarkdownTarget = 'markdown' | 'search';

interface State {
  target: MarkdownTarget;
  invoke: Invoker;
  /** inside `<pre>`: emit raw text only */
  pre: boolean;
  /** inside inline content (paragraph, heading, table cell) */
  inline: boolean;
  heading: boolean;
  /** set by `ul`/`ol` for each item, consumed by `li` */
  list?: { ordered: boolean; index: number };
}

const defaultInvoke: Invoker = (component, props) => component(props);

const ROOT_STATE: State = {
  target: 'markdown',
  invoke: defaultInvoke,
  pre: false,
  inline: false,
  heading: false,
};

const CLIENT_REFERENCE = Symbol.for('react.client.reference');
const REACT_LAZY = Symbol.for('react.lazy');
const REACT_MEMO = Symbol.for('react.memo');
const REACT_FORWARD_REF = Symbol.for('react.forward_ref');

/** one frame per component render, so the walker knows which component opted in */
interface Frame {
  optedIn: boolean;
  target: MarkdownTarget;
  invoke: Invoker;
}

const NOT_OPTED_IN = Symbol();
const store = new AsyncLocalStorage<Frame>({
  name: 'fumadocs:markdown',
});

/**
 * The target that the current component is being rendered into Markdown for, calling it opts the component in.
 */
export function asMarkdown(): MarkdownTarget | false {
  const frame = store.getStore();
  if (!frame) return false;

  frame.optedIn = true;
  return frame.target;
}

/**
 * The element types of `jsxComponents()`, each stands for a component under its MDX tag: a component kept as JSX is
 * named after its tag, as function names are minified in production builds and a component can have several tags.
 */
const tagged = new WeakMap<WeakKey, { tag: string; type: unknown }>();

/** a missing component. Declared for its prototype: React reads it, and a proxy below would answer as a member tag */
function Missing() {
  return null;
}

/**
 * The element types of the tags under `prefix`, read from `target`: the type of a tag has the ones of its member tags,
 * like `<Tabs.Tab>`.
 */
function tagTypes<T extends object>(target: T, components: unknown, prefix = ''): T {
  return new Proxy(target, {
    get(target, key, receiver) {
      if (typeof key !== 'string' || key in target) return Reflect.get(target, key, receiver);

      const type = (components as Record<string, unknown> | undefined)?.[key] ?? Missing;
      if (typeof type === 'string') return type;
      const element = tagTypes(Missing, type, `${prefix}${key}.`);
      tagged.set(element, { tag: prefix + key, type });
      return element;
    },
  });
}

/**
 * Resolve the MDX components of a generated Markdown component (`remarkLLMs` with `output: 'function'`):
 * a missing component is serialized as JSX syntax by `renderToMarkdown`.
 */
export function jsxComponents(
  components: Record<string, ElementType> | undefined,
): Record<string, ElementType> {
  // a target of its own: a proxy can't return another value for a frozen property of its target
  return tagTypes({}, components);
}

export type MarkdownTag = (
  strings: TemplateStringsArray,
  ...values: ReactNode[]
) => Promise<string>;

export type MarkdownHelper = MarkdownTag & {
  /**
   * Like `md`, but trims the result, prefixes every line (empty lines receive the trimmed prefix, e.g. `>` instead of
   * `> `) and returns it as a block.
   */
  linePrefix: (prefix: string) => MarkdownTag;
  /**
   * Like `md`, but trims the result, indents every non-empty line and returns it as a block.
   */
  indent: (size?: number) => MarkdownTag;
};

export function createRenderer(invoke: Invoker = defaultInvoke): {
  /**
   * Render a React tree into a Markdown document.
   */
  renderToMarkdown: (node: ReactNode, options?: { target?: MarkdownTarget }) => Promise<string>;
  /**
   * Render a page element into Markdown, `undefined` when its component doesn't call `asMarkdown()`.
   */
  renderRoute: (element: ReactElement) => Promise<string | undefined>;
  /**
   * Tagged template for Markdown, interpolated values can be strings, React nodes, promises, or arrays of them.
   *
   * Use `md\`${children}\`` inside a component to stringify its children before manipulating them, the result is not
   * trimmed so block-level output keeps its trailing blank line.
   *
   * Formatters (Prettier, oxfmt) format `md` templates as Markdown and may move the content onto its own indented lines,
   * so a leading empty line, the indentation before the closing backtick and the common indentation are removed.
   */
  md: MarkdownHelper;
} {
  async function renderToMarkdown(
    node: ReactNode,
    { target = 'markdown' }: { target?: MarkdownTarget } = {},
  ): Promise<string> {
    // a search record is inline content, so its elements stay on one line like search dialogs show them
    return (
      await walk(node, { ...ROOT_STATE, target, invoke, inline: target === 'search' })
    ).trim();
  }

  async function renderRoute(element: ReactElement): Promise<string | undefined> {
    if (typeof element.type !== 'function' || element.type.prototype?.isReactComponent) return;

    const result = await optIn(element.type as Component, element.props, 'markdown', invoke);
    if (result !== NOT_OPTED_IN) return renderToMarkdown(result);
  }

  /** for the target of the component that renders it */
  async function render(node: ReactNode): Promise<string> {
    const frame = store.getStore();
    return walk(node, {
      ...ROOT_STATE,
      target: frame?.target ?? 'markdown',
      invoke: frame?.invoke ?? invoke,
    });
  }

  const md: MarkdownHelper = Object.assign(
    async function md(strings: TemplateStringsArray, ...values: ReactNode[]): Promise<string> {
      const parts = dedent(strings);
      const resolved = await Promise.all(values.map(render));
      const out = [parts[0]!];
      for (let i = 0; i < resolved.length; i++) out.push(resolved[i]!, parts[i + 1]!);
      return joinBlocks(out);
    },
    {
      linePrefix(prefix: string): MarkdownTag {
        return async (strings, ...values) => {
          const text = (await md(strings, ...values)).trim();
          return text.length === 0 ? '' : `\n${prefixLines(text, prefix)}\n\n`;
        };
      },
      indent(size = 2): MarkdownTag {
        return md.linePrefix(' '.repeat(size));
      },
    },
  );

  return { renderToMarkdown, renderRoute, md };
}

/** stands in for interpolations while dedenting, so their lines count as content */
const PLACEHOLDER = '\0';

function dedent(strings: readonly string[]): string[] {
  const lines = strings.join(PLACEHOLDER).split('\n');
  if (lines.length === 1) return [...strings];

  if (lines[0]!.trim().length === 0) lines.shift();
  // the indentation before the closing backtick, an empty last line is the author's own trailing newline
  const last = lines[lines.length - 1]!;
  if (lines.length > 1 && last.length > 0 && last.trim().length === 0) lines.pop();

  let indent = Infinity;
  for (const line of lines) {
    if (line.trim().length > 0) indent = Math.min(indent, /^[ \t]*/.exec(line)![0].length);
  }

  let out = '';
  for (let i = 0; i < lines.length; i++) {
    if (i > 0) out += '\n';
    out += indent === Infinity ? lines[i] : lines[i]!.slice(Math.min(indent, lines[i]!.length));
  }

  return out.split(PLACEHOLDER);
}

/**
 * Prefix every line, empty lines receive the trimmed prefix (e.g. `>` instead of `> `).
 */
function prefixLines(text: string, prefix: string): string {
  const empty = prefix.trimEnd();
  return text.replace(/^.*$/gm, (line) => (line.length === 0 ? empty : prefix + line));
}

/** Join Markdown with at most one blank line where the parts meet, the blank lines in a part are content (e.g. code). */
function joinBlocks(parts: string[]): string {
  let out = '';
  /** line breaks at the end of `out` */
  let breaks = 0;
  for (const part of parts) {
    let lead = 0;
    while (part[lead] === '\n') lead++;
    const text = part.slice(Math.min(lead, Math.max(0, lead + breaks - 2)));
    out += text;
    if (lead === part.length) {
      breaks += text.length;
      continue;
    }
    breaks = 0;
    while (part[part.length - 1 - breaks] === '\n') breaks++;
  }
  return out;
}

/**
 * Render a component in its own frame, `NOT_OPTED_IN` when it never calls `asMarkdown()`.
 *
 * A component that throws before opting in (e.g. it needs a context that only exists on its own route) is treated the
 * same, it has no Markdown form.
 */
async function optIn(
  component: Component,
  props: unknown,
  target: MarkdownTarget,
  invoke: Invoker,
): Promise<ReactNode | typeof NOT_OPTED_IN> {
  const frame: Frame = { optedIn: false, target, invoke };

  try {
    const result = await store.run(frame, () => invoke(component, props));
    return frame.optedIn ? result : NOT_OPTED_IN;
  } catch (e) {
    if (frame.optedIn) throw e;
    return NOT_OPTED_IN;
  }
}

async function walk(node: ReactNode, state: State): Promise<string> {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string') return node;
  if (typeof node === 'number' || typeof node === 'bigint') return String(node);
  if (isThenable(node)) return walk(await node, state);
  if (isValidElement(node)) return element(node.type, node.props as Props, state);
  if (typeof node === 'object' && Symbol.iterator in node) {
    const parts = await Promise.all(Array.from(node, (child) => walk(child, state)));
    return state.pre ? parts.join('') : joinBlocks(parts);
  }

  return '';
}

async function element(type: unknown, props: Props, state: State, tag?: string): Promise<string> {
  const entry = tagged.get(type as WeakKey);
  if (entry) return element(entry.type, props, state, entry.tag);
  if (type === Missing) return jsx(tag ?? 'Component', props, state);
  if (typeof type === 'string') return host(type, props, state);
  // client references can be callable proxies (Vite RSC) that throw when called, check them first
  if (isClientReference(type)) return jsx(tag ?? clientReferenceName(type.$$id), props, state);
  if (typeof type === 'function') {
    if (type.prototype?.isReactComponent)
      return jsx(tag ?? componentName(type as Component), props, state);
    return component(type as Component, props, state, tag);
  }
  // Fragment, Suspense, StrictMode, Profiler, Activity
  if (typeof type === 'symbol') return walk(props.children, state);

  if (typeof type === 'object' && type !== null) {
    const special = type as {
      $$typeof?: symbol;
      type?: unknown;
      render?: Component;
      _payload?: unknown;
      _init?: (payload: unknown) => unknown;
    };

    switch (special.$$typeof) {
      case REACT_LAZY:
        return element(await resolveLazy(special), props, state, tag);
      case REACT_MEMO:
        return element(special.type, props, state, tag);
      case REACT_FORWARD_REF:
        return component(special.render!, props, state, tag);
    }
  }

  return '';
}

async function component(
  fn: Component,
  props: Props,
  state: State,
  tag: string | undefined,
): Promise<string> {
  const result = await optIn(fn, props, state.target, state.invoke);
  if (result === NOT_OPTED_IN) return jsx(tag ?? componentName(fn), props, state);
  return walk(result, state);
}

function componentName(fn: Component): string {
  const { displayName, name } = fn as { displayName?: unknown; name?: string };
  return typeof displayName === 'string' && displayName ? displayName : name || 'Component';
}

async function resolveLazy(type: {
  _payload?: unknown;
  _init?: (payload: unknown) => unknown;
}): Promise<unknown> {
  for (;;) {
    try {
      return type._init!(type._payload);
    } catch (e) {
      // pending: React throws the thenable
      if (!isThenable(e)) throw e;
      await e;
    }
  }
}

/**
 * The export name of a client reference, or a PascalCase name from its file for default exports.
 */
function clientReferenceName(id: unknown): string {
  if (typeof id !== 'string') return 'Component';

  try {
    id = decodeURIComponent(id);
  } catch {
    // bundlers may URL-encode the module id, keep as-is otherwise
  }

  const hash = (id as string).lastIndexOf('#');
  const exportName = hash === -1 ? '' : (id as string).slice(hash + 1);
  if (exportName && exportName !== 'default') return exportName;

  const file = (hash === -1 ? (id as string) : (id as string).slice(0, hash)).split(/[\\/]/).pop()!;
  let name = '';
  for (const part of file.replace(/\.[^.]+$/, '').split(/[^\w$]+/)) {
    if (part) name += part[0]!.toUpperCase() + part.slice(1);
  }

  return name || 'Component';
}

const MAX_ATTRIBUTE_LENGTH = 1024;
const PRESENTATIONAL_PROPS = new Set(['children', 'className', 'style', 'tabIndex']);

/**
 * Serialize a component without a Markdown form: as JSX syntax, or for search as an HTML tag like search dialogs render.
 */
async function jsx(name: string, props: Props, state: State): Promise<string> {
  if (state.target === 'search')
    return toHtmlTag(name, props, (await walk(props.children, { ...state, inline: true })).trim());

  let open = `<${name}`;
  for (const key in props) {
    if (PRESENTATIONAL_PROPS.has(key)) continue;
    const attr = attribute(key, props[key]);
    if (attr !== undefined) open += ` ${attr}`;
  }

  const children = await walk(props.children, state);
  if (state.inline) {
    return children.trim().length === 0 ? `${open} />` : `${open}>${children}</${name}>`;
  }

  const body = children.trim();
  if (body.length === 0) return `\n${open} />\n\n`;
  return `\n${open}>\n${body}\n</${name}>\n\n`;
}

function attribute(key: string, value: unknown): string | undefined {
  if (value === true) return key;
  if (value === false || value === null || value === undefined) return;
  if (typeof value === 'string') {
    return value.length > MAX_ATTRIBUTE_LENGTH ? undefined : `${key}=${JSON.stringify(value)}`;
  }
  if (typeof value === 'number' || typeof value === 'bigint') return `${key}={${value}}`;
  if (typeof value === 'function' || typeof value === 'symbol' || isValidElement(value)) return;

  try {
    const json = JSON.stringify(value, (_, v: unknown) => (isValidElement(v) ? undefined : v));
    // large data props (e.g. a whole OpenAPI document) are noise in JSX syntax
    if (json === undefined || json.length > MAX_ATTRIBUTE_LENGTH) return;
    return `${key}={${json}}`;
  } catch {
    return;
  }
}

// the rows and cells of a table, until it formats them
const ROW = '\u001e';
const CELL = '\u001f';

const INLINE_TAGS = new Set([
  'a',
  'abbr',
  'b',
  'cite',
  'code',
  'del',
  'em',
  'i',
  'kbd',
  'label',
  'mark',
  'q',
  's',
  'small',
  'span',
  'strong',
  'sub',
  'sup',
  'time',
  'u',
]);

const DROP_TAGS = new Set([
  'head',
  'link',
  'meta',
  'noscript',
  'script',
  'style',
  'svg',
  'template',
  'title',
]);

async function host(tag: string, props: Props, state: State): Promise<string> {
  if (DROP_TAGS.has(tag)) return '';
  if (state.target === 'search' && (tag === 'img' || tag === 'pre')) return '';

  if (state.pre) {
    if (tag === 'br') return '\n';
    return walk(props.children, state);
  }

  const children = (override: Partial<State>) => walk(props.children, { ...state, ...override });

  switch (tag) {
    case 'p': {
      const c = (await children({ inline: true })).trim();
      return state.inline ? `${c} ` : `\n${c}\n\n`;
    }
    case 'h1':
    case 'h2':
    case 'h3':
    case 'h4':
    case 'h5':
    case 'h6': {
      const c = (await children({ inline: true, heading: true })).trim().replace(/\s*\n\s*/g, ' ');
      return `\n${'#'.repeat(Number(tag[1]))} ${c}\n\n`;
    }
    case 'a': {
      const href = typeof props.href === 'string' ? props.href : undefined;
      const c = await children({ inline: true });
      // anchor links in headings (e.g. fumadocs headings), search has the text of links
      if (!href || state.target === 'search' || (state.heading && href.startsWith('#'))) return c;
      const url = markdownUrl(href);
      return `[${c.trim() || url}](${url})`;
    }
    case 'strong':
    case 'b':
      return wrap(await children({ inline: true }), '**');
    case 'em':
    case 'i':
      return wrap(await children({ inline: true }), '*');
    case 'del':
    case 's':
      return wrap(await children({ inline: true }), '~~');
    case 'code':
    case 'kbd': {
      const c = await children({ inline: true, pre: true });
      // multi-line code without a `<pre>` ancestor (e.g. `pre` mapped to a client component)
      if (c.includes('\n') && !state.inline) return codeFence(detectLang(props), c);
      return inlineCode(c);
    }
    case 'pre':
      return codeFence(detectLang(props), await children({ pre: true }));
    case 'blockquote':
      return `\n${prefixLines((await children({ inline: false })).trim(), '> ')}\n\n`;
    case 'ul':
    case 'ol': {
      const ordered = tag === 'ol';
      let index = typeof props.start === 'number' ? props.start : 1;

      const items = await Promise.all(
        flatten(props.children).map((child) => {
          if (!isValidElement(child)) return typeof child === 'string' ? child.trim() : '';
          return walk(child, { ...state, inline: false, list: { ordered, index: index++ } });
        }),
      );

      return joinBlocks(['\n', ...items, '\n']);
    }
    case 'li': {
      const marker = state.list?.ordered ? `${state.list.index}. ` : '- ';
      const items = flatten(props.children);
      const parts = await Promise.all(
        items.map((child) => walk(child, { ...state, inline: false })),
      );
      let body = '';
      for (const [i, part] of parts.entries()) {
        const child = items[i];
        // keep nested lists tight
        if (isValidElement(child) && (child.type === 'ul' || child.type === 'ol'))
          body = body.trimEnd() + part;
        else body = joinBlocks([body, part]);
      }
      return `${marker}${prefixLines(body.trim(), ' '.repeat(marker.length)).slice(marker.length)}\n`;
    }
    case 'img': {
      if (typeof props.src !== 'string') return '';
      const alt = typeof props.alt === 'string' ? props.alt : '';
      const image = `![${alt}](${markdownUrl(props.src)})`;
      return state.inline ? image : `\n${image}\n\n`;
    }
    case 'hr':
      return '\n---\n\n';
    case 'br':
      return '\n';
    case 'table': {
      const rows: string[][] = [];
      // without the text before the first row & cell
      for (const row of (await children({ inline: false })).split(ROW).slice(1))
        rows.push(row.split(CELL).slice(1));
      return rows.length === 0 ? '' : `\n${markdownTable(rows)}\n\n`;
    }
    case 'tr':
      return `${ROW}${await children({ inline: false })}`;
    case 'th':
    case 'td':
      return `${CELL}${await children({ inline: true })}`;
  }

  if (INLINE_TAGS.has(tag)) return children({ inline: true });
  const c = (await children({ inline: false })).trim();
  return c.length === 0 ? '' : `\n${c}\n\n`;
}

/** encoded like browsers do, the characters end the URL in Markdown */
function markdownUrl(url: string): string {
  return url.trim().replace(/[\s<>]/g, encodeURIComponent);
}

function wrap(text: string, marker: string): string {
  const [, lead, core, trail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text)!;
  return core ? `${lead}${marker}${core}${marker}${trail}` : text;
}

function codeFence(lang: string, code: string): string {
  const text = code.replace(/\n$/, '');
  const fence = '`'.repeat(Math.max(3, longestRun(text, '`') + 1));
  return `\n${fence}${lang}\n${text}\n${fence}\n\n`;
}

function inlineCode(text: string): string {
  const fence = '`'.repeat(longestRun(text, '`') + 1);
  const pad = text.startsWith('`') || text.endsWith('`') ? ' ' : '';
  return `${fence}${pad}${text}${pad}${fence}`;
}

function longestRun(text: string, char: string): number {
  let max = 0;
  let current = 0;

  for (const c of text) {
    current = c === char ? current + 1 : 0;
    if (current > max) max = current;
  }

  return max;
}

/** from `data-lang` or a `language-*` class name, of the element or its `<code>` child */
function detectLang(props: Props): string {
  const lang = props['data-lang'] ?? props.lang;
  if (typeof lang === 'string' && lang.length > 0) return lang;

  const fromClass = (className: unknown) =>
    typeof className === 'string'
      ? /(?:^|\s)(?:language|lang)-([\w+#.-]+)/.exec(className)?.[1]
      : undefined;
  let out = fromClass(props.className);

  for (const child of flatten(props.children)) {
    if (out) break;
    if (isValidElement(child) && child.type === 'code')
      out = fromClass((child.props as Props).className);
  }

  return out ?? '';
}

/**
 * Direct children, flattened through arrays and fragments.
 */
function flatten(node: ReactNode, out: ReactNode[] = []): ReactNode[] {
  if (node === null || node === undefined || typeof node === 'boolean') return out;
  if (isValidElement(node)) {
    if (typeof node.type === 'symbol') flatten((node.props as Props).children, out);
    else out.push(node);
  } else if (typeof node === 'object' && Symbol.iterator in node) {
    for (const child of node) flatten(child, out);
  } else {
    out.push(node);
  }

  return out;
}

function isClientReference(type: unknown): type is { $$id?: unknown } {
  return (
    (typeof type === 'function' || (typeof type === 'object' && type !== null)) &&
    (type as { $$typeof?: unknown }).$$typeof === CLIENT_REFERENCE
  );
}

function isThenable(value: unknown): value is PromiseLike<ReactNode> {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { then?: unknown }).then === 'function'
  );
}
