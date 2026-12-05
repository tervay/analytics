import { FileText, Zap } from 'lucide-react';
import { useState } from 'react';

import { SITES } from '../../shared/sites';
import type { Activity, Dim, Realtime, Scope } from '../../shared/types';
import { useMetrics, useRealtime, useSummary } from '../api';
import { LiveDot } from '../components/live-dot';
import { PageHeader } from '../components/page-header';
import { WorldMap } from '../components/world-map';
import { display } from '../dims';
import { ago, integer } from '../format';

const WINDOW_MS = 30 * 60_000;

const KINDS = [
  { label: 'All', kind: null },
  { label: 'Views', kind: 'pageview' },
  { label: 'Events', kind: 'event' },
] as const;

const LISTS: { title: string; dim: Dim }[] = [
  { title: 'Pages', dim: 'path' },
  { title: 'Sources', dim: 'referrer' },
  { title: 'Countries', dim: 'country' },
];

const describeActivity = (a: Activity) => {
  if (a.kind === 'event') {
    const props = Object.entries(
      JSON.parse(a.props ?? '{}') as Record<string, unknown>,
    )
      .map(([key, value]) => `${key} = ${String(value)}`)
      .join(' · ');
    return {
      label: a.name ?? '',
      detail: [props, `on ${a.path}`].filter(Boolean).join(' · '),
    };
  }
  return {
    label: a.path,
    detail: [a.title, a.referrer && `from ${a.referrer}`]
      .filter(Boolean)
      .join(' · '),
  };
};

function Pulse({ live, scope }: { live: Realtime; scope: Scope }) {
  const totals = useSummary(scope).data?.current;
  const max = Math.max(1, ...live.minutes.map((m) => m.pageviews));
  return (
    <section className="surface flex flex-wrap overflow-hidden rounded-xl">
      <div className="flex flex-[1_1_280px] flex-col gap-5 p-6 shadow-[1px_0_0_var(--line)]">
        <div className="flex flex-col gap-1.5">
          <span className="inline-flex items-center gap-2.5 text-[13px] font-medium text-muted">
            <LiveDot large />
            Visitors online
          </span>
          <span className="text-[56px] leading-15 font-[650] tracking-[-0.035em] tabular-nums">
            {live.active}
          </span>
          <span className="text-[13px] text-muted">
            Active in the last 5 minutes
          </span>
        </div>
        <dl className="grid grid-cols-3 gap-3">
          {(
            [
              ['Visitors', totals?.visitors],
              ['Views', totals?.pageviews],
              ['Events', totals?.events],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="flex flex-col gap-0.5">
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="text-lg font-semibold tabular-nums">
                {value === undefined ? '–' : integer(value)}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="flex min-w-0 flex-[999_1_520px] flex-col gap-3 p-6">
        <div className="flex items-center text-[13px]">
          <span className="font-semibold">Views per minute</span>
          <span className="ml-auto inline-flex items-center gap-1.5 text-muted">
            <span
              aria-hidden="true"
              className="size-2.5 rounded-[3px] bg-accent"
            />
            Views
          </span>
        </div>
        <div
          role="img"
          aria-label="Views per minute over the last 30 minutes"
          className="flex h-45 items-end gap-1 shadow-[0_1px_0_var(--line)]"
        >
          {live.minutes.map((minute, i) => (
            <div
              key={i}
              title={`${minute.pageviews} views, ${live.minutes.length - 1 - i} min ago`}
              className={`flex-1 rounded-t bg-accent transition-[height] duration-500 ${i === live.minutes.length - 1 ? 'opacity-45' : ''}`}
              style={{ height: `${(minute.pageviews / max) * 92}%` }}
            />
          ))}
        </div>
        <div className="flex justify-between text-[11px] text-muted tabular-nums">
          <span>30 min ago</span>
          <span>20 min</span>
          <span>10 min</span>
          <span>Now</span>
        </div>
      </div>
    </section>
  );
}

function Feed({ recent, now }: { recent: Activity[]; now: number }) {
  const [kind, setKind] = useState<(typeof KINDS)[number]['kind']>(null);
  const items = recent.filter((a) => !kind || a.kind === kind);
  return (
    <section className="surface min-w-0 flex-[999_1_560px] overflow-hidden rounded-xl">
      <div className="flex items-center gap-3 py-3 pr-3 pl-5 shadow-[0_1px_0_var(--line)]">
        <h2 className="text-[15px] font-semibold">Activity</h2>
        <div role="group" aria-label="Activity type" className="seg ml-auto">
          {KINDS.map((k) => (
            <button
              key={k.label}
              aria-pressed={k.kind === kind}
              onClick={() => setKind(k.kind)}
            >
              {k.label}
            </button>
          ))}
        </div>
      </div>
      <ol>
        {items.map((a) => {
          const { label, detail } = describeActivity(a);
          return (
            <li
              key={`${a.ts}${a.kind}${a.path}${a.name}`}
              className="flex animate-in items-center gap-3 px-5 py-2.5 shadow-[0_1px_0_var(--line)] duration-500 fade-in last:shadow-none"
            >
              <span className="w-11 shrink-0 text-xs text-muted tabular-nums">
                {ago(a.ts, now)}
              </span>
              <span
                className={`flex size-7.5 shrink-0 items-center justify-center rounded-lg ${
                  a.kind === 'event'
                    ? 'bg-live-soft text-live'
                    : 'bg-accent-soft text-accent-text'
                }`}
              >
                {a.kind === 'event' ? (
                  <Zap aria-label="Event" className="size-3.75" />
                ) : (
                  <FileText aria-label="Pageview" className="size-3.75" />
                )}
              </span>
              <span className="flex min-w-0 flex-1 flex-col leading-4.5">
                <span className="truncate font-medium">{label}</span>
                <span className="truncate text-xs text-muted">{detail}</span>
              </span>
              <span className="hidden shrink-0 text-xs text-muted sm:inline">
                {[a.browser, a.device && display('device', a.device).label]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
              {a.country && (
                <span className="flex h-4.5 w-6.5 shrink-0 items-center justify-center rounded bg-press text-[10px] font-semibold tracking-wide text-muted">
                  {a.country}
                </span>
              )}
            </li>
          );
        })}
        {items.length === 0 && (
          <li className="px-5 py-10 text-center text-muted">
            Nothing in the last 30 minutes
          </li>
        )}
      </ol>
    </section>
  );
}

function TopList({
  scope,
  title,
  dim,
}: {
  scope: Scope;
  title: string;
  dim: Dim;
}) {
  const rows = useMetrics(scope, dim, 5).data ?? [];
  const max = Math.max(1, ...rows.map((r) => r.visitors));
  return (
    <section className="surface rounded-xl px-2.5 pt-3.5 pb-2.5">
      <div className="flex items-center px-2.5 pb-1.5">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        <span className="ml-auto text-xs font-medium text-muted">Visitors</span>
      </div>
      {rows.map((row) => {
        const { label, code } = display(dim, row.value);
        return (
          <div
            key={row.value}
            className="relative flex h-8.5 items-center gap-2.5 rounded-lg px-2.5"
          >
            <div
              aria-hidden="true"
              className="absolute inset-y-0.75 left-0 rounded-md bg-accent-soft"
              style={{ width: `${(row.visitors / max) * 100}%` }}
            />
            {code && (
              <span className="relative flex h-4.5 w-6.5 shrink-0 items-center justify-center rounded bg-press text-[10px] font-semibold tracking-wide text-muted">
                {code}
              </span>
            )}
            <span className="relative min-w-0 flex-1 truncate">{label}</span>
            <span className="relative font-medium tabular-nums">
              {integer(row.visitors)}
            </span>
          </div>
        );
      })}
      {rows.length === 0 && (
        <p className="px-2.5 py-4 text-muted">No visitors</p>
      )}
    </section>
  );
}

export function RealtimeView({ site }: { site: string }) {
  const { data, dataUpdatedAt } = useRealtime(site);
  const scope: Scope = {
    site,
    from: dataUpdatedAt - WINDOW_MS,
    to: dataUpdatedAt + 1,
    filters: [],
  };
  return (
    <>
      <PageHeader
        title="Realtime"
        subtitle={
          <span className="text-muted">
            {SITES.get(site)?.[0]} · Last 30 minutes · Updates every 5 seconds
          </span>
        }
      />
      {data ? (
        <>
          <Pulse live={data} scope={scope} />
          <div className="flex flex-wrap items-start gap-5">
            <Feed recent={data.recent} now={dataUpdatedAt} />
            <div className="flex min-w-0 flex-[1_1_340px] flex-col gap-5">
              <section className="surface flex flex-col gap-2 rounded-xl px-5 pt-4 pb-3">
                <h2 className="text-[15px] font-semibold">Where they are</h2>
                <WorldMap scope={scope} color="var(--live)" noun="visitors" />
              </section>
              {LISTS.map((list) => (
                <TopList
                  key={list.dim}
                  scope={scope}
                  title={list.title}
                  dim={list.dim}
                />
              ))}
            </div>
          </div>
        </>
      ) : (
        <div className="h-64 animate-pulse rounded-xl bg-press" />
      )}
    </>
  );
}
