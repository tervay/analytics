import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { type PointerEvent, useState } from 'react';

import { type Metrics, type Scope, UNITS, type Unit } from '../../shared/types';
import { useSeries, useSummary } from '../api';
import {
  bucketLabel,
  compact,
  decimal,
  duration,
  integer,
  percent,
  ratio,
} from '../format';
import { spanLabel, unitAllowed } from '../state';

type Kpi = {
  label: string;
  value: (m: Metrics) => number;
  format: (n: number) => string;
  axis: (n: number) => string;
  lowerIsBetter?: boolean;
};

const KPIS: Kpi[] = [
  {
    label: 'Visitors',
    value: (m) => m.visitors,
    format: integer,
    axis: compact,
  },
  { label: 'Visits', value: (m) => m.sessions, format: integer, axis: compact },
  { label: 'Views', value: (m) => m.pageviews, format: integer, axis: compact },
  {
    label: 'Bounce rate',
    value: (m) => ratio(m.bounces, m.sessions),
    format: percent,
    axis: percent,
    lowerIsBetter: true,
  },
  {
    label: 'Avg. engaged time',
    value: (m) => ratio(m.engagedMs, m.sessions),
    format: duration,
    axis: duration,
  },
  {
    label: 'Views per visit',
    value: (m) => ratio(m.pageviews, m.sessions),
    format: decimal,
    axis: (n) => n.toFixed(1),
  },
];

const UNIT_LABELS: Record<Unit, string> = {
  hour: 'Hour',
  day: 'Day',
  month: 'Month',
};

const HEIGHT = 264;

const niceMax = (value: number) => {
  if (value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  const n = value / power;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * power;
};

function Delta({
  current,
  previous,
  lowerIsBetter,
}: {
  current: number;
  previous: number;
  lowerIsBetter?: boolean;
}) {
  if (!previous)
    return <span className="text-xs text-muted">No prior data</span>;
  const change = (current - previous) / previous;
  const good = lowerIsBetter ? change <= 0 : change >= 0;
  const Arrow = change >= 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      className={`inline-flex h-5 items-center gap-0.5 rounded-md px-1.5 text-xs font-semibold tabular-nums ${
        good ? 'bg-up-soft text-up' : 'bg-down-soft text-down'
      }`}
    >
      <Arrow aria-hidden="true" className="size-3" strokeWidth={2.6} />
      <span className="sr-only">{change >= 0 ? 'up' : 'down'}</span>
      {percent(Math.abs(change))}
    </span>
  );
}

function Chart({
  scope,
  unit,
  kpi,
  compare,
}: {
  scope: Scope;
  unit: Unit;
  kpi: Kpi;
  compare: boolean;
}) {
  const { data, isPlaceholderData } = useSeries(scope, unit);
  const [hover, setHover] = useState<number | null>(null);
  if (!data) return <div className="h-72 animate-pulse rounded-lg bg-press" />;

  const current = data.current.map(kpi.value);
  const previous = data.current.map((_, i) => {
    const point = data.previous[i];
    return point ? kpi.value(point) : 0;
  });
  const n = current.length;
  const max = niceMax(
    Math.max(...current, ...(compare ? previous : [])) * 1.08,
  );
  const x = (i: number) => (n > 1 ? (i / (n - 1)) * 1000 : 500);
  const y = (v: number) => HEIGHT - (v / max) * HEIGHT;
  const line = (values: number[]) =>
    values
      .map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`)
      .join(' ');
  const tickCount = Math.min(n, 6);
  const ticks = [
    ...new Set(
      Array.from({ length: tickCount }, (_, i) =>
        Math.round((i * (n - 1)) / Math.max(1, tickCount - 1)),
      ),
    ),
  ];

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setHover(
      Math.max(
        0,
        Math.min(
          n - 1,
          Math.round(((e.clientX - rect.left) / rect.width) * (n - 1)),
        ),
      ),
    );
  };

  const tip =
    hover === null
      ? null
      : {
          i: hover,
          left: x(hover) / 10,
          point: data.current[hover],
          prev: data.previous[hover],
        };

  return (
    <div
      className={`relative mb-6 ml-11 h-66 transition-opacity ${isPlaceholderData ? 'opacity-60' : ''}`}
    >
      {[0, 0.25, 0.5, 0.75, 1].map((f) => (
        <div
          key={f}
          aria-hidden="true"
          className="absolute inset-x-0 h-px bg-line"
          style={{ bottom: `${f * 100}%` }}
        >
          <span className="absolute -top-1.75 -left-11 w-9 text-right text-[11px] leading-3.5 text-muted tabular-nums">
            {kpi.axis(max * f)}
          </span>
        </div>
      ))}
      <svg
        role="img"
        aria-label={`${kpi.label} by ${unit}, ${spanLabel(scope.from, scope.to)}`}
        viewBox={`0 0 1000 ${HEIGHT}`}
        preserveAspectRatio="none"
        className="absolute inset-0 size-full overflow-visible"
      >
        <defs>
          <linearGradient id="traffic-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--accent)" stopOpacity="0.22" />
            <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d={`${line(current)} L${x(n - 1)},${HEIGHT} L${x(0)},${HEIGHT} Z`}
          fill="url(#traffic-fill)"
        />
        {compare && (
          <path
            d={line(previous)}
            fill="none"
            stroke="var(--muted)"
            strokeOpacity="0.55"
            strokeWidth="1.5"
            strokeDasharray="4 4"
            vectorEffect="non-scaling-stroke"
          />
        )}
        <path
          d={line(current)}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="2"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {tip?.point && (
        <>
          <div
            aria-hidden="true"
            className="absolute inset-y-0 w-px bg-muted/35"
            style={{ left: `${tip.left}%` }}
          />
          <div
            aria-hidden="true"
            className="absolute -mt-1.25 -ml-1.25 size-2.5 rounded-full bg-card shadow-[0_0_0_2px_var(--accent)]"
            style={{
              left: `${tip.left}%`,
              top: `${(y(current[tip.i] ?? 0) / HEIGHT) * 100}%`,
            }}
          />
          <div
            className="popup pointer-events-none absolute top-2 z-10 flex min-w-49 flex-col gap-1.5 rounded-xl px-3 py-2.5 text-[13px]"
            style={
              tip.left > 62
                ? {
                    left: `calc(${tip.left}% - 14px)`,
                    transform: 'translateX(-100%)',
                  }
                : { left: `calc(${tip.left}% + 14px)` }
            }
          >
            <span className="font-semibold">
              {bucketLabel(tip.point.t, unit, true)}
            </span>
            <span className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="size-2 rounded-xs bg-accent"
              />
              {kpi.label}
              <span className="ml-auto font-semibold tabular-nums">
                {kpi.format(current[tip.i] ?? 0)}
              </span>
            </span>
            {compare && tip.prev && (
              <>
                <span className="flex items-center gap-2 text-muted">
                  <span aria-hidden="true" className="h-0.5 w-2 bg-muted" />
                  {bucketLabel(tip.prev.t, unit, true)}
                  <span className="ml-auto pl-3 tabular-nums">
                    {kpi.format(previous[tip.i] ?? 0)}
                  </span>
                </span>
                <span className="flex justify-end">
                  <Delta
                    current={current[tip.i] ?? 0}
                    previous={previous[tip.i] ?? 0}
                    lowerIsBetter={kpi.lowerIsBetter}
                  />
                </span>
              </>
            )}
          </div>
        </>
      )}
      <div
        aria-hidden="true"
        className="absolute inset-0"
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
      />
      {ticks.map((i) => {
        const point = data.current[i];
        return (
          point && (
            <span
              key={i}
              aria-hidden="true"
              className="absolute top-68 -translate-x-1/2 text-[11px] whitespace-nowrap text-muted tabular-nums"
              style={{ left: `${x(i) / 10}%` }}
            >
              {bucketLabel(point.t, unit)}
            </span>
          )
        );
      })}
    </div>
  );
}

export function Traffic({
  scope,
  unit,
  compare,
  onUnit,
}: {
  scope: Scope;
  unit: Unit;
  compare: boolean;
  onUnit: (unit: Unit) => void;
}) {
  const { data, isPlaceholderData } = useSummary(scope);
  const [selected, setSelected] = useState(0);
  const kpi = KPIS[selected] ?? KPIS[0]!;
  const previous = { from: 2 * scope.from - scope.to, to: scope.from };

  return (
    <section
      aria-label="Traffic"
      className="surface overflow-hidden rounded-xl"
    >
      <div
        className={`grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-px bg-line shadow-[0_1px_0_var(--line)] transition-opacity ${
          isPlaceholderData ? 'opacity-60' : ''
        }`}
      >
        {KPIS.map((k, i) => (
          <button
            key={k.label}
            aria-pressed={i === selected}
            onClick={() => setSelected(i)}
            className="group flex cursor-pointer flex-col gap-1.5 bg-card px-5 pt-4 pb-4.5 text-left shadow-[inset_0_2px_0_transparent] transition-shadow hover:bg-[linear-gradient(var(--hover),var(--hover))] aria-pressed:shadow-[inset_0_2px_0_var(--accent)]"
          >
            <span className="text-[13px] font-medium text-muted group-aria-pressed:text-fg">
              {k.label}
            </span>
            {data ? (
              <>
                <span className="text-[26px] leading-8 font-[650] tracking-[-0.025em] tabular-nums">
                  {k.format(k.value(data.current))}
                </span>
                <span className="flex items-center gap-2">
                  <Delta
                    current={k.value(data.current)}
                    previous={k.value(data.previous)}
                    lowerIsBetter={k.lowerIsBetter}
                  />
                  <span className="text-xs text-muted tabular-nums">
                    from {k.format(k.value(data.previous))}
                  </span>
                </span>
              </>
            ) : (
              <span className="my-1 h-12 w-24 animate-pulse rounded-md bg-press" />
            )}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-4 px-5 pt-4 pb-5">
        <div className="flex flex-wrap items-center gap-4 text-[13px]">
          <span className="inline-flex items-center gap-2 font-medium">
            <span
              aria-hidden="true"
              className="size-2.5 rounded-[3px] bg-accent"
            />
            {kpi.label}
          </span>
          {compare && (
            <span className="inline-flex items-center gap-2 text-muted">
              <svg aria-hidden="true" width="16" height="4">
                <line
                  x1="0"
                  y1="2"
                  x2="16"
                  y2="2"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeDasharray="3 3"
                />
              </svg>
              Previous period · {spanLabel(previous.from, previous.to)}
            </span>
          )}
          <div role="group" aria-label="Granularity" className="seg ml-auto">
            {UNITS.map((u) => (
              <button
                key={u}
                aria-pressed={u === unit}
                disabled={!unitAllowed(u, scope.from, scope.to)}
                onClick={() => onUnit(u)}
              >
                {UNIT_LABELS[u]}
              </button>
            ))}
          </div>
        </div>
        <Chart scope={scope} unit={unit} kpi={kpi} compare={compare} />
      </div>
    </section>
  );
}
