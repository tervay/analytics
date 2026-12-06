import { Dialog } from '@base-ui/react/dialog';
import { Tabs } from '@base-ui/react/tabs';
import { ArrowRight, Funnel, Search, X } from 'lucide-react';
import { useState } from 'react';

import type { Filter, MetricRow, Scope } from '../../shared/types';
import { useMetrics, useSummary } from '../api';
import { DIM_LABELS, display, type Tab } from '../dims';
import { integer, percent, ratio } from '../format';

const ROWS = 30;

const metricOf = (tab: Tab) =>
  tab.dim === 'event' || tab.dim === 'prop' ? 'events' : 'visitors';

function Rows({
  rows,
  tab,
  total,
  onFilter,
}: {
  rows: MetricRow[];
  tab: Tab;
  total: number;
  onFilter: (filter: Filter) => void;
}) {
  const metric = metricOf(tab);
  const max = Math.max(1, ...rows.map((r) => r[metric]));
  return rows.map((row) => {
    const { label, code } = display(tab.dim, row.value, tab.prefix);
    return (
      <div
        key={row.value}
        className="group relative flex h-9 items-center gap-3 rounded-lg px-2.5 hover:bg-hover"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0.75 left-0 rounded-md bg-accent-soft"
          style={{ width: `${(row[metric] / max) * 100}%` }}
        />
        <button
          onClick={() => onFilter({ dim: tab.dim, op: 'eq', value: row.value })}
          title={`Filter by ${label}`}
          className="relative flex h-9 min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
        >
          {code && (
            <span className="flex h-4.5 w-6.5 shrink-0 items-center justify-center rounded bg-press text-[10px] font-semibold tracking-wide text-muted">
              {code}
            </span>
          )}
          <span className="truncate">{label}</span>
          <Funnel
            aria-hidden="true"
            className="size-3.25 shrink-0 text-muted opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
          />
        </button>
        <span className="relative font-medium tabular-nums">
          {integer(row[metric])}
        </span>
        <span className="relative w-11 text-right text-xs text-muted tabular-nums">
          {percent(ratio(row[metric], total))}
        </span>
      </div>
    );
  });
}

function ViewAll({
  scope,
  tab,
  total,
  onFilter,
}: {
  scope: Scope;
  tab: Tab;
  total: number;
  onFilter: (filter: Filter) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setQuery('');
      }}
    >
      <Dialog.Trigger className="btn w-full justify-center text-muted">
        View all
        <ArrowRight className="size-3.5" />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-scrim transition-opacity data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup className="popup fixed top-[12vh] left-1/2 z-50 flex max-h-[76vh] w-[calc(100vw-32px)] max-w-160 -translate-x-1/2 flex-col overflow-hidden rounded-xl outline-none transition-[opacity,scale] data-ending-style:scale-98 data-ending-style:opacity-0 data-starting-style:scale-98 data-starting-style:opacity-0">
          {open && (
            <AllRows
              scope={scope}
              tab={tab}
              total={total}
              query={query}
              onQuery={setQuery}
              onFilter={(filter) => {
                onFilter(filter);
                setOpen(false);
              }}
            />
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function AllRows({
  scope,
  tab,
  total,
  query,
  onQuery,
  onFilter,
}: {
  scope: Scope;
  tab: Tab;
  total: number;
  query: string;
  onQuery: (query: string) => void;
  onFilter: (filter: Filter) => void;
}) {
  const { data = [] } = useMetrics(scope, tab.dim, 500, tab.prefix);
  const needle = query.trim().toLowerCase();
  const rows = data.filter(
    (row) =>
      !needle ||
      display(tab.dim, row.value, tab.prefix)
        .label.toLowerCase()
        .includes(needle),
  );
  return (
    <>
      <div className="flex items-center gap-3 py-4 pr-4 pl-5 shadow-[0_1px_0_var(--line)]">
        <Dialog.Title className="text-base font-[650] tracking-[-0.01em]">
          {tab.label}
        </Dialog.Title>
        <span className="text-[13px] text-muted tabular-nums">
          {integer(data.length)} rows
        </span>
        <Dialog.Close
          aria-label="Close"
          className="btn ml-auto w-8 justify-center px-0"
        >
          <X className="size-4" />
        </Dialog.Close>
      </div>
      <div className="relative px-4 py-3">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-5.5 left-7 size-3.75 text-muted"
        />
        <input
          autoFocus
          aria-label="Search"
          placeholder="Search…"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          className="h-8.5 w-full rounded-lg bg-card pr-2.5 pl-8.5 shadow-[inset_0_0_0_1px_var(--line)] outline-none placeholder:text-muted focus-visible:shadow-[inset_0_0_0_2px_var(--accent)]"
        />
      </div>
      <div className="flex gap-3 px-6.5 pb-1.5 text-xs font-medium text-muted">
        <span className="flex-1">{DIM_LABELS[tab.dim]}</span>
        <span className="capitalize">{metricOf(tab)}</span>
        <span className="w-11 text-right">Share</span>
      </div>
      <div className="flex flex-col overflow-auto px-4 pb-4">
        <Rows rows={rows} tab={tab} total={total} onFilter={onFilter} />
        {rows.length === 0 && (
          <p className="my-6 text-center text-muted">No matches</p>
        )}
      </div>
    </>
  );
}

function Panel({
  scope,
  tab,
  onFilter,
}: {
  scope: Scope;
  tab: Tab;
  onFilter: (filter: Filter) => void;
}) {
  const { data, isPlaceholderData } = useMetrics(
    scope,
    tab.dim,
    ROWS,
    tab.prefix,
  );
  const total = useSummary(scope).data?.current[metricOf(tab)] ?? 0;
  return (
    <>
      <div className="relative flex min-h-74 flex-1 flex-col">
        <div
          className={`absolute inset-0 flex flex-col overflow-y-auto px-2.5 py-2 transition-opacity ${isPlaceholderData ? 'opacity-60' : ''}`}
        >
          {!data ? (
            Array.from({ length: 5 }, (_, i) => (
              <div
                key={i}
                className="m-1 h-7 animate-pulse rounded-md bg-press"
              />
            ))
          ) : data.length === 0 ? (
            <p className="m-auto text-muted">No data for this period</p>
          ) : (
            <Rows rows={data} tab={tab} total={total} onFilter={onFilter} />
          )}
        </div>
      </div>
      <div className="px-2.5 pb-2.5">
        <ViewAll scope={scope} tab={tab} total={total} onFilter={onFilter} />
      </div>
    </>
  );
}

export function Breakdown({
  scope,
  label,
  tabs,
  onFilter,
}: {
  scope: Scope;
  label: string;
  tabs: Tab[];
  onFilter: (filter: Filter) => void;
}) {
  const [active, setActive] = useState(0);
  const tab = tabs[active] ?? tabs[0]!;
  return (
    <Tabs.Root
      value={active}
      onValueChange={(value) => setActive(Number(value))}
      className="flex min-w-0 flex-1 flex-col"
    >
      <div className="flex items-center gap-5 px-5 shadow-[0_1px_0_var(--line)]">
        <Tabs.List
          aria-label={label}
          className="relative flex gap-5 overflow-x-auto"
        >
          {tabs.map((t, i) => (
            <Tabs.Tab
              key={t.label}
              value={i}
              className="h-12 shrink-0 cursor-pointer px-0.5 font-medium whitespace-nowrap text-muted transition-colors hover:text-fg data-active:text-fg"
            >
              {t.label}
            </Tabs.Tab>
          ))}
          <Tabs.Indicator className="absolute bottom-0 left-(--active-tab-left) h-0.5 w-(--active-tab-width) bg-accent transition-[left,width] duration-200" />
        </Tabs.List>
        <span className="ml-auto text-xs font-medium text-muted capitalize">
          {metricOf(tab)}
        </span>
      </div>
      <Panel scope={scope} tab={tab} onFilter={onFilter} />
    </Tabs.Root>
  );
}
