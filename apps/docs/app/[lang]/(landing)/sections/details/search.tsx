'use client';
import {
  type ComponentProps,
  type CSSProperties,
  Fragment,
  type KeyboardEvent,
  type ReactNode,
  useState,
} from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  type SearchResultRecord,
  type SearchResultTable,
  useFetchSearch,
  useHighlightQuery,
} from 'fumadocs-core/search/client';
import { toJsx, type ToJsxOptions } from 'fumadocs-core/utils/hast-to-jsx';
import { useSearchContext } from 'fumadocs-ui/contexts/search';
import { ChevronRight, Hash, Search } from 'lucide-react';
import { cn } from '@/lib/cn';
import { defaultFramework } from '@/lib/framework';
import m from '../../ui/material.module.css';
import { Body, Hint, near, palette, replay } from '../../ui/stage';
import { plate, Plate, plateRoot } from '../../ui/story';
import { answer, seed } from './data';
import { device, pose } from './pose';
import s from './search.module.css';

const { field, list, keys } = device;

/** a seat's live part, on its floor, and the light the set casts on it */
function seat(rect: typeof field): CSSProperties {
  const x = rect.x + 1;
  const y = rect.y + 1;
  return {
    left: x,
    top: y,
    width: rect.w - 2,
    height: rect.h - 2,
    borderRadius: rect.r - 1,
    transform: `translateZ(${-rect.depth}px)`,
    '--seat-x': String(x),
    '--seat-y': String(y),
    '--face-w': String(pose.wide.w),
    '--face-h': String(pose.wide.h),
  } as CSSProperties;
}

// the results render as the search dialog of the docs draws them
function Children({ children }: { children?: ReactNode }) {
  return children;
}

function Cell({ children }: { children?: ReactNode }) {
  return (
    <div className="min-w-0 not-last:truncate last:line-clamp-2">
      {/* WebKit paints no `::highlight()` on text placed directly in a `-webkit-box`, as `line-clamp` makes the cell */}
      <span>{children}</span>
    </div>
  );
}

// `custom` elements are the JSX of records, `toJsx()` types only intrinsic ones
const components = {
  a: 'span' as const,
  custom: Children,
  p: (props: ComponentProps<'p'>) => <p {...props} className="min-w-0" />,
  pre: (props: ComponentProps<'pre'>) => (
    <pre
      {...props}
      className="not-prose my-0.5 max-h-20 overflow-hidden rounded-md border bg-fd-secondary p-2 text-fd-secondary-foreground"
    />
  ),
};
const text: ToJsxOptions = { components };
const cells: ToJsxOptions = {
  components: {
    ...components,
    table: Children,
    thead: Children,
    tbody: Children,
    tr: Children,
    th: Cell,
    td: Cell,
  },
};
// a table's header shows once, above its rows
const rowCells: ToJsxOptions = { components: { ...cells.components, thead: () => null } };

export function SearchDevice() {
  const { lang } = useParams<{ lang: string }>();
  const { search, onSearchChange, isLoading, data } = useFetchSearch({
    locale: lang,
    tag: defaultFramework,
  });
  const { hotKey } = useSearchContext();
  const router = useRouter();
  const [typed, setTyped] = useState(false);
  const [active, setActive] = useState(answer);
  const [used, setUsed] = useState(false);
  // the designed search stays until the first one of the reader returns
  const result = typed && !search ? undefined : (data ?? seed);
  // the scroll-in brings in the designed results, live ones show at once
  const rise = result === seed ? s.rise : undefined;
  const highlight = useHighlightQuery(result?.query ?? '');

  const rows: SearchResultRecord[] = [];
  for (const item of result?.items ?? []) {
    if (item.type === 'table') rows.push(...item.rows);
    else rows.push(item);
  }
  const current = rows.find((row) => row.id === active) ?? rows[0];

  function onKeyDown(e: KeyboardEvent) {
    if (!current || e.nativeEvent.isComposing) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      router.push(current.url);
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : rows.length - 1;
      const next = rows[(rows.indexOf(current) + step) % rows.length];
      setActive(next.id);
      document.getElementById(`details-${next.id}`)?.scrollIntoView({ block: 'nearest' });
    }
  }

  function option(item: SearchResultRecord, table?: SearchResultTable) {
    let options = text;
    if (table) options = table.header ? rowCells : cells;
    const content = toJsx(item.hastContent, options);

    return (
      <div
        key={item.id}
        id={`details-${item.id}`}
        role="option"
        aria-selected={item === current}
        onPointerMove={() => setActive(item.id)}
        onClick={() => router.push(item.url)}
        className={cn(
          'cursor-default',
          table
            ? 'col-span-full grid grid-cols-subgrid items-baseline px-3 py-1.5 not-first:border-t'
            : 'relative shrink-0 overflow-hidden rounded-lg px-2.5 py-2 text-sm',
          !table && rise,
          item === current && 'bg-fd-accent text-fd-accent-foreground',
        )}
      >
        {table ? (
          <div
            ref={highlight}
            className={cn(
              'contents',
              // rows without header, like the props of type tables
              !table.header &&
                '*:first:font-medium *:first:text-fd-primary *:nth-2:text-xs *:not-first:text-fd-muted-foreground',
            )}
          >
            {content}
          </div>
        ) : (
          <>
            <div className="inline-flex items-center text-xs whitespace-nowrap text-fd-muted-foreground empty:hidden">
              {item.breadcrumbs?.map((crumb, i) => (
                <Fragment key={i}>
                  {i > 0 && <ChevronRight aria-hidden className="size-4 rtl:rotate-180" />}
                  {crumb}
                </Fragment>
              ))}
            </div>
            {item.type !== 'page' && (
              <div role="none" className="absolute inset-y-0 inset-s-3 w-px bg-fd-border" />
            )}
            {item.type === 'heading' && (
              <Hash
                aria-hidden
                className="absolute inset-s-6 top-2.5 size-4 text-fd-muted-foreground"
              />
            )}
            <div
              ref={highlight}
              className={cn(
                'prose prose-sm min-w-0',
                item.type === 'text' && 'ps-4',
                item.type === 'heading' && 'ps-8',
                item.type === 'text' ? 'text-fd-popover-foreground/80' : 'font-medium text-inherit',
              )}
            >
              {content}
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <Body
      {...pose}
      depth={0}
      shadow={false}
      // the slab, its seats and pockets are the set's image; the live parts lie in them
      className="hidden"
      out={
        <>
          {/* the field: its input shows no focus of its own, the field does */}
          <div
            className={cn(
              palette,
              s.seat,
              'flex items-center gap-2 bg-fd-popover px-3 text-fd-foreground has-focus-visible:ring-2 has-focus-visible:ring-fd-ring has-focus-visible:ring-inset',
            )}
            style={seat(field)}
          >
            <Search
              aria-hidden
              className={cn(
                'size-5 shrink-0 text-fd-muted-foreground',
                isLoading && 'animate-pulse duration-400',
              )}
            />
            <input
              role="combobox"
              aria-label="Search"
              aria-expanded={rows.length > 0}
              aria-controls="details-results"
              aria-activedescendant={current && `details-${current.id}`}
              aria-autocomplete="list"
              placeholder="Search"
              value={typed ? search : seed.query}
              onChange={(e) => {
                setTyped(true);
                onSearchChange(e.target.value);
              }}
              onKeyDown={onKeyDown}
              className={cn(
                s.query,
                'w-0 flex-1 bg-transparent text-[17px] placeholder:text-fd-muted-foreground focus-visible:outline-hidden',
              )}
            />
            <span aria-hidden className={cn(s.light, near)} />
          </div>
          {/* the set's light dims the table's small muted labels below AA, so they take the foreground */}
          <div
            className={cn(
              palette,
              s.seat,
              'bg-fd-popover text-fd-foreground [--color-fd-muted-foreground:var(--color-fd-foreground)]',
            )}
            style={seat(list)}
          >
            <div
              id="details-results"
              role={rows.length > 0 ? 'listbox' : undefined}
              aria-label="Results"
              className={cn(
                'flex h-full w-[272px] flex-col overflow-y-auto p-1 [scrollbar-width:none] [zoom:1.2] [&_::highlight(fd-search)]:text-fd-primary [&_::highlight(fd-search)]:underline',
              )}
            >
              {result?.items.length === 0 && (
                <p role="status" className="py-12 text-center text-sm">
                  No results found
                </p>
              )}
              {result?.items.map((item) =>
                item.type === 'table' ? (
                  <div
                    key={item.id}
                    role={item.header ? 'group' : undefined}
                    aria-labelledby={item.header ? `details-table-${item.id}` : undefined}
                    className={cn('ms-3 shrink-0 border-s py-2 ps-3.25 pe-2.5', rise)}
                  >
                    <div
                      className="grid gap-x-3 overflow-hidden rounded-lg border bg-fd-card text-sm"
                      style={{
                        gridTemplateColumns: `${'fit-content(30%) '.repeat(item.columns - 1)}minmax(30%, 1fr)`,
                      }}
                    >
                      {item.header && (
                        <div
                          id={`details-table-${item.id}`}
                          ref={highlight}
                          aria-hidden
                          className="col-span-full grid grid-cols-subgrid bg-fd-secondary px-3 py-1 text-xs text-fd-muted-foreground"
                        >
                          {toJsx(item.header, cells)}
                        </div>
                      )}
                      {item.rows.map((row) => option(row, item))}
                    </div>
                  </div>
                ) : (
                  option(item)
                ),
              )}
            </div>
            <span aria-hidden className={cn(s.light, near)} />
          </div>
          {/* the hotkey's caps, pressed as one chord: the designed search again */}
          <button
            type="button"
            aria-label="Search again"
            onClick={(e) => {
              setTyped(false);
              onSearchChange('');
              setActive(answer);
              replay(e.currentTarget);
              setUsed(true);
            }}
            className={cn(
              m.key,
              'pointer-events-auto absolute cursor-pointer outline-offset-2 outline-orange [--mm:3.4px] focus-visible:outline-2',
            )}
            style={{
              left: keys.x + keys.inset,
              top: keys.y + keys.inset,
              width: keys.gap + keys.size,
              height: keys.size,
              borderRadius: keys.r - keys.inset,
            }}
          >
            {hotKey.map((key, i) => (
              <span
                key={i}
                className={cn(m.cap, 'text-[12px] font-medium')}
                style={{
                  inset: 'auto',
                  left: i * keys.gap,
                  top: 0,
                  width: keys.size,
                  height: keys.size,
                }}
              >
                {key.display}
              </span>
            ))}
          </button>
          <Hint
            used={used}
            style={{
              left: keys.x - 3,
              top: keys.y - 3,
              width: keys.gap + keys.size + 2 * keys.inset + 6,
              height: keys.size + 2 * keys.inset + 6,
              borderRadius: keys.r + 3,
            }}
          />
        </>
      }
    />
  );
}

export function SearchKey() {
  const { setOpenSearch, hotKey } = useSearchContext();
  return (
    <button
      type="button"
      onClick={() => setOpenSearch(true)}
      className={cn(plateRoot(), plate.ring)}
    >
      <Plate>
        <Search aria-hidden strokeWidth={2} className="size-3.5 shrink-0" />
        Search the docs
        <kbd className="flex gap-[0.5ch] font-[inherit] opacity-60">
          {hotKey.map((key, i) => (
            <span key={i}>{key.display}</span>
          ))}
        </kbd>
      </Plate>
    </button>
  );
}
