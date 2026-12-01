'use client';
import { type KeyboardEvent, useState } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import type { SearchResultTable } from 'fumadocs-core/search/client';
import {
  SearchDialog,
  SearchDialogHeader,
  SearchDialogIcon,
  SearchDialogInput,
  SearchDialogListItem,
  SearchDialogListTable,
  type SearchItemType,
  useSearch,
} from 'fumadocs-ui/components/dialog/search';
import { useSearchContext } from 'fumadocs-ui/contexts/search';
import { ChevronDown, Search } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Grille, Key } from '../../ui/material';
import { Body, Hint, Pane, type Pose, replay, Screen } from '../../ui/stage';
import { result } from './data';

/** the dialog never opens: its content lies on the device */
const handle = Dialog.createHandle();
const table = result.items.find((item): item is SearchResultTable => item.type === 'table')!;
const options = table.rows;

/** each strip names its own table, so the ids of their headers stay unique */
const strips: { table: SearchResultTable; header?: boolean }[] = [
  { table: { ...table, rows: [] }, header: true },
  ...table.rows.map((row) => ({ table: { ...table, id: `${table.id}-${row.id}`, rows: [row] } })),
];

export function SearchDevice(poses: { wide: Pose; tall?: Pose }) {
  return (
    <SearchDialog
      open={false}
      onOpenChange={() => {}}
      dialogHandle={handle}
      search={result.query}
      onSearchChange={() => {}}
      data={result}
    >
      <Device {...poses} />
    </SearchDialog>
  );
}

/** `<SearchDialogList />` would take its keys from the window while the dialog is closed. */
function Device(poses: { wide: Pose; tall?: Pose }) {
  const { onSelect, getActive, setActive } = useSearch();
  const [used, setUsed] = useState(false);

  function move(by: number) {
    const index = options.findIndex((item) => item.id === getActive());
    const next = index === -1 ? 0 : index + by;
    setActive(options.at(next % options.length)?.id ?? null);
  }

  function onKeyDown(e: KeyboardEvent) {
    const index = options.findIndex((item) => item.id === getActive());
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      move(e.key === 'ArrowDown' ? 1 : -1);
    }
    if (e.key === 'Enter' && index !== -1) {
      e.preventDefault();
      onSelect(options[index]);
    }
  }

  // a click that ends selecting a result's text keeps the reader here
  function onClick(item: SearchItemType) {
    if (getSelection()?.isCollapsed !== false) onSelect(item);
  }

  return (
    <Body
      {...poses}
      radius={18}
      baked
      out={strips.map((strip, i) => (
        <Pane
          key={strip.table.id}
          rise={16 * (strips.length - i)}
          at={(strips.length - 1 - i) * 6}
          className={cn(
            'inset-x-[30px]',
            ['top-[110px] h-[26px]', 'top-[140px] h-[50px]', 'top-[194px] h-[50px]'][i],
          )}
        >
          {/* the table's frame and indent stay on the screen */}
          <div
            className={cn(
              'grid content-center text-[12px] @max-[480px]:[zoom:0.75] *:m-0 *:border-0 *:p-0 [&>div>div]:grid-cols-[4.5rem_minmax(0,1fr)]! [&>div>div]:rounded-none [&>div>div]:border-0 [&>div>div]:bg-transparent [&_::highlight(fd-search)]:text-fd-primary [&_::highlight(fd-search)]:underline',
              strip.header
                ? '[&>div>div]:h-full [&_[id^=fd-search-table]]:h-full [&_[id^=fd-search-table]]:items-center'
                : '[&_[id^=fd-search-table]]:hidden',
            )}
          >
            <SearchDialogListTable
              table={strip.table}
              Item={(props) => <SearchDialogListItem {...props} />}
              onSelect={onClick}
            />
          </div>
        </Pane>
      ))}
    >
      <Screen live className="inset-x-[12px] top-[12px] bottom-[52px]">
        {/* the popup: its input shows no focus of its own, the popup does */}
        <div className="flex min-h-0 flex-col overflow-hidden bg-fd-popover has-focus-visible:ring-2 has-focus-visible:ring-fd-ring has-focus-visible:ring-inset @max-[480px]:[zoom:0.75]">
          <SearchDialogHeader>
            <SearchDialogIcon />
            <SearchDialogInput readOnly onKeyDown={onKeyDown} />
          </SearchDialogHeader>
        </div>
      </Screen>
      <div className="absolute inset-x-0 bottom-0 h-[52px] [--spacing:calc(var(--mm)/10)]">
        <Grille className="absolute top-90 left-70 h-84 w-310" />
        <div className="absolute inset-y-0 right-0 w-330">
          <Key
            label="Next result"
            icon={ChevronDown}
            onClick={() => move(1)}
            className="top-130 left-100"
          />
          <Key
            label="Search again"
            icon={Search}
            variant="orange"
            onClick={(e) => {
              replay(e.currentTarget);
              setUsed(true);
            }}
            className="top-130 left-210"
          />
          <Hint used={used} className="top-130 left-210 size-124 -translate-1/2 rounded-full" />
        </div>
      </div>
    </Body>
  );
}

export function SearchKey() {
  const { setOpenSearch, hotKey } = useSearchContext();
  return (
    <button
      type="button"
      onClick={() => setOpenSearch(true)}
      className="group/key inline-flex cursor-pointer items-center gap-2.5 rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-orange"
    >
      <kbd className="inline-flex h-6 items-center gap-1 rounded-full bg-orange px-2.5 font-[inherit] text-on-orange">
        {hotKey.map((key, i) => (
          <span key={i}>{key.display}</span>
        ))}
      </kbd>
      <span className="group-hover/key:underline group-hover/key:underline-offset-4">
        search the docs
      </span>
    </button>
  );
}
