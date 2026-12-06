import { CircleAlert, CircleCheck, CircleX, Funnel } from 'lucide-react';
import { useState } from 'react';

import { SITES } from '../../shared/sites';
import {
  type Filter,
  type Scope,
  THRESHOLDS,
  type Vital,
  type VitalDim,
  VITALS,
  type VitalStat,
} from '../../shared/types';
import { useVitals } from '../api';
import { DateRange } from '../components/date-range';
import { FilterBar } from '../components/filter-bar';
import { PageHeader } from '../components/page-header';
import { DIM_LABELS, display } from '../dims';
import { integer, percent, ratio } from '../format';
import { scopeOf, type State, useNow, withFilter } from '../state';

const ms = (n: number) =>
  n < 1000 ? `${Math.round(n)} ms` : `${(n / 1000).toFixed(2)} s`;

const INFO: Record<
  Vital,
  { name: string; full: string; format: (n: number) => string }
> = {
  lcp: { name: 'LCP', full: 'Largest Contentful Paint', format: ms },
  inp: { name: 'INP', full: 'Interaction to Next Paint', format: ms },
  cls: {
    name: 'CLS',
    full: 'Cumulative Layout Shift',
    format: (n) => n.toFixed(2),
  },
  fcp: { name: 'FCP', full: 'First Contentful Paint', format: ms },
  ttfb: { name: 'TTFB', full: 'Time to First Byte', format: ms },
};

const RATINGS = {
  good: { label: 'Good', icon: CircleCheck, text: 'text-up', fill: 'bg-up' },
  needs: {
    label: 'Needs improvement',
    icon: CircleAlert,
    text: 'text-warn',
    fill: 'bg-warn',
  },
  poor: { label: 'Poor', icon: CircleX, text: 'text-down', fill: 'bg-down' },
};
type Rating = keyof typeof RATINGS;

const rate = (vital: Vital, value: number): Rating => {
  const [good, poor] = THRESHOLDS[vital];
  return value <= good ? 'good' : value <= poor ? 'needs' : 'poor';
};

const shares = (stat: VitalStat): Record<Rating, number> => ({
  good: ratio(stat.good, stat.n),
  needs: ratio(stat.n - stat.good - stat.poor, stat.n),
  poor: ratio(stat.poor, stat.n),
});

const BREAKDOWNS: { dim: VitalDim; label: string }[] = [
  { dim: 'path', label: 'Pages' },
  { dim: 'device', label: 'Devices' },
  { dim: 'country', label: 'Countries' },
  { dim: 'browser', label: 'Browsers' },
  { dim: 'connection', label: 'Connection' },
  { dim: 'viewport', label: 'Viewports' },
];

function Score({ vital, value }: { vital: Vital; value: number }) {
  const { label, icon: Icon, text } = RATINGS[rate(vital, value)];
  return (
    <span className="inline-flex items-center gap-1.5 tabular-nums">
      <Icon aria-label={label} className={`size-3.5 shrink-0 ${text}`} />
      {INFO[vital].format(value)}
    </span>
  );
}

function Card({ vital, stat }: { vital: Vital; stat?: VitalStat }) {
  const { name, full, format } = INFO[vital];
  const split = stat && shares(stat);
  const rating = stat && RATINGS[rate(vital, stat.p75)];
  return (
    <section className="surface flex flex-col gap-3 rounded-xl px-5 pt-4 pb-4.5">
      <div className="flex flex-col">
        <span className="font-semibold">{name}</span>
        <span className="text-xs text-muted">{full}</span>
      </div>
      {stat && split && rating ? (
        <>
          <div className="flex flex-col gap-1">
            <span className="text-[26px] leading-8 font-[650] tracking-[-0.025em] tabular-nums">
              {format(stat.p75)}
            </span>
            <span className="inline-flex items-center gap-1.5 text-[13px] font-medium">
              <rating.icon
                aria-hidden="true"
                className={`size-3.75 ${rating.text}`}
              />
              {rating.label}
            </span>
          </div>
          <div
            role="img"
            aria-label={`${percent(split.good)} good, ${percent(split.needs)} needs improvement, ${percent(split.poor)} poor`}
            className="flex h-2 gap-0.5"
          >
            {(Object.keys(RATINGS) as Rating[]).map(
              (r) =>
                split[r] > 0 && (
                  <div
                    key={r}
                    title={`${RATINGS[r].label}: ${percent(split[r])}`}
                    className={`rounded-xs ${RATINGS[r].fill}`}
                    style={{ flexGrow: split[r] }}
                  />
                ),
            )}
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted tabular-nums">
            {(Object.keys(RATINGS) as Rating[]).map((r) => (
              <span key={r} className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className={`size-2 rounded-xs ${RATINGS[r].fill}`}
                />
                {r === 'needs' ? 'Needs work' : RATINGS[r].label}{' '}
                {percent(split[r])}
              </span>
            ))}
          </div>
          <span className="text-xs text-muted tabular-nums">
            {integer(stat.n)} samples
          </span>
        </>
      ) : (
        <span className="my-1 text-muted">No data</span>
      )}
    </section>
  );
}

function Overall({ scope }: { scope: Scope }) {
  const { data, isPlaceholderData } = useVitals(scope, 1);
  if (!data) return <div className="h-56 animate-pulse rounded-xl bg-press" />;
  const row = data[0];
  return (
    <div
      className={`grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-5 transition-opacity ${isPlaceholderData ? 'opacity-60' : ''}`}
    >
      {VITALS.map((v) => (
        <Card key={v} vital={v} stat={row?.[v]} />
      ))}
    </div>
  );
}

function Breakdown({
  scope,
  onFilter,
}: {
  scope: Scope;
  onFilter: (filter: Filter) => void;
}) {
  const [{ dim }, setTab] = useState(BREAKDOWNS[0]!);
  const { data, isPlaceholderData } = useVitals(scope, 15, dim);
  return (
    <section className="surface min-w-0 overflow-hidden rounded-xl">
      <div className="flex flex-wrap items-center gap-3 py-3 pr-3 pl-5 shadow-[0_1px_0_var(--line)]">
        <h2 className="text-[15px] font-semibold">p75 by {DIM_LABELS[dim]}</h2>
        <div
          role="group"
          aria-label="Breakdown"
          className="seg ml-auto max-w-full overflow-x-auto"
        >
          {BREAKDOWNS.map((b) => (
            <button
              key={b.dim}
              aria-pressed={b.dim === dim}
              onClick={() => setTab(b)}
            >
              {b.label}
            </button>
          ))}
        </div>
      </div>
      <div
        className={`overflow-x-auto px-2.5 py-2 transition-opacity ${isPlaceholderData ? 'opacity-60' : ''}`}
      >
        <table className="w-full min-w-170 text-left">
          <thead className="text-xs text-muted">
            <tr>
              <th className="w-full px-2.5 py-2 font-medium">
                {DIM_LABELS[dim]}
              </th>
              <th className="px-2.5 py-2 text-right font-medium">Samples</th>
              {VITALS.map((v) => (
                <th
                  key={v}
                  title={INFO[v].full}
                  className="px-2.5 py-2 text-right font-medium"
                >
                  {INFO[v].name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data?.map((row) => {
              const { label, code } = display(dim, row.value);
              return (
                <tr key={row.value} className="group hover:bg-hover">
                  <td className="max-w-0 rounded-l-lg px-2.5">
                    <button
                      onClick={() =>
                        onFilter({ dim, op: 'eq', value: row.value })
                      }
                      title={`Filter by ${label}`}
                      className="flex h-9 w-full min-w-0 cursor-pointer items-center gap-2 text-left"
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
                  </td>
                  <td className="px-2.5 text-right text-muted tabular-nums">
                    {integer(row.samples)}
                  </td>
                  {VITALS.map((v) => {
                    const stat = row[v];
                    return (
                      <td
                        key={v}
                        className="px-2.5 text-right whitespace-nowrap last:rounded-r-lg"
                      >
                        {stat ? (
                          <Score vital={v} value={stat.p75} />
                        ) : (
                          <span className="text-muted">–</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
        {data?.length === 0 && (
          <p className="my-10 text-center text-muted">
            No vitals for this period
          </p>
        )}
      </div>
    </section>
  );
}

export function VitalsView({
  state,
  update,
}: {
  state: State;
  update: (patch: Partial<State>) => void;
}) {
  const now = useNow();
  const scope = scopeOf(state, now);
  return (
    <>
      <PageHeader
        title="Web Vitals"
        subtitle={
          <span className="text-muted">
            {SITES.get(state.site)?.[0]} · 75th percentile of real visits
          </span>
        }
      >
        <DateRange
          range={state.range}
          from={scope.from}
          to={scope.to}
          now={now}
          onChange={(range) => update({ range })}
        />
      </PageHeader>
      <FilterBar
        scope={scope}
        filters={state.filters}
        onChange={(filters) => update({ filters })}
      />
      <Overall scope={scope} />
      <Breakdown
        scope={scope}
        onFilter={(filter) => {
          const filters = withFilter(state.filters, filter);
          if (filters !== state.filters) update({ filters });
        }}
      />
    </>
  );
}
