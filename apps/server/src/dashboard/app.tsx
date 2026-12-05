import { useEffect, useState } from 'react';
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  type ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from '@/components/ui/chart';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

import { SITES } from '../shared/sites';
import {
  type Metrics,
  RANGES,
  type Range,
  type Stats,
  type TableDim,
  type TableRow as StatsRow,
} from '../shared/types';

const SITE_IDS = [...SITES.keys()];
const RANGE_LABELS: Record<Range, string> = {
  7: 'Last 7 days',
  30: 'Last 30 days',
  90: 'Last 90 days',
  365: 'Last 12 months',
};

const integer = new Intl.NumberFormat();
const percent = new Intl.NumberFormat(undefined, {
  style: 'percent',
  maximumFractionDigits: 0,
});
const regions = new Intl.DisplayNames(undefined, { type: 'region' });

const ratio = (a: number, b: number) => (b ? a / b : 0);

const duration = (ms: number) => {
  const seconds = Math.round(ms / 1000);
  return seconds < 60
    ? `${seconds}s`
    : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
};

const shortDay = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });

const countryName = (code: string) => {
  try {
    return regions.of(code) ?? code;
  } catch {
    return code;
  }
};

const KPIS: {
  label: string;
  value: (m: Metrics) => number;
  format: (n: number) => string;
}[] = [
  { label: 'Visitors', value: (m) => m.visitors, format: integer.format },
  { label: 'Pageviews', value: (m) => m.pageviews, format: integer.format },
  { label: 'Sessions', value: (m) => m.sessions, format: integer.format },
  {
    label: 'Bounce rate',
    value: (m) => ratio(m.bounces, m.sessions),
    format: percent.format,
  },
  {
    label: 'Avg. engaged time',
    value: (m) => ratio(m.engagedMs, m.sessions),
    format: duration,
  },
];

const TABLES: {
  dim: TableDim;
  title: string;
  metric: 'visitors' | 'events';
  format?: (value: string) => string;
}[] = [
  { dim: 'path', title: 'Pages', metric: 'visitors' },
  { dim: 'referrer', title: 'Referrers', metric: 'visitors' },
  {
    dim: 'country',
    title: 'Countries',
    metric: 'visitors',
    format: countryName,
  },
  { dim: 'browser', title: 'Browsers', metric: 'visitors' },
  { dim: 'device', title: 'Devices', metric: 'visitors' },
  { dim: 'event', title: 'Events', metric: 'events' },
  { dim: 'prop', title: 'Event properties', metric: 'events' },
];

const chartConfig = {
  visitors: { label: 'Visitors', color: 'var(--chart-1)' },
  pageviews: { label: 'Pageviews', color: 'var(--chart-2)' },
} satisfies ChartConfig;

function useStats(site: string, days: Range) {
  const [state, setState] = useState<{ stats?: Stats; error?: string }>({});
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/stats?site=${encodeURIComponent(site)}&days=${days}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
        setState({ stats: (await res.json()) as Stats });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setState({ error: String(error) });
      });
    return () => controller.abort();
  }, [site, days]);
  return state;
}

function Kpi({
  label,
  current,
  previous,
  format,
}: {
  label: string;
  current: number;
  previous: number;
  format: (n: number) => string;
}) {
  const change = previous ? (current - previous) / previous : null;
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="text-sm font-normal text-muted-foreground">
          {label}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-semibold tabular-nums">
          {format(current)}
        </div>
        <div className="text-xs text-muted-foreground tabular-nums">
          {change === null
            ? 'No prior data'
            : `${change >= 0 ? '▲' : '▼'} ${percent.format(Math.abs(change))} vs prior`}
        </div>
      </CardContent>
    </Card>
  );
}

function TopTable({
  title,
  rows,
  metric,
  format = (value) => value,
}: {
  title: string;
  rows: StatsRow[];
  metric: 'visitors' | 'events';
  format?: (value: string) => string;
}) {
  const max = Math.max(1, ...rows.map((row) => row[metric]));
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No data yet</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{title}</TableHead>
                <TableHead className="text-right capitalize">
                  {metric}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.value}>
                  <TableCell className="relative w-full max-w-0">
                    <div
                      className="absolute inset-y-1 left-0 rounded-sm bg-primary/10"
                      style={{ width: `${(row[metric] / max) * 100}%` }}
                    />
                    <span className="relative block truncate" title={row.value}>
                      {format(row.value)}
                    </span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {integer.format(row[metric])}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

export function App() {
  const [site, setSite] = useState(SITE_IDS[0] ?? '');
  const [days, setDays] = useState<Range>(30);
  const { stats, error } = useStats(site, days);

  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-4 p-4 md:p-8">
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-xl font-semibold">Analytics</h1>
        <Select value={site} onValueChange={(value) => value && setSite(value)}>
          <SelectTrigger aria-label="Site">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SITE_IDS.map((id) => (
              <SelectItem key={id} value={id}>
                {id}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={days}
          items={RANGES.map((value) => ({ value, label: RANGE_LABELS[value] }))}
          onValueChange={(value) => value && setDays(value)}
        >
          <SelectTrigger aria-label="Date range">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {RANGES.map((value) => (
              <SelectItem key={value} value={value}>
                {RANGE_LABELS[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </header>

      {error && (
        <Card>
          <CardContent className="text-sm text-destructive">
            Failed to load stats: {error}
          </CardContent>
        </Card>
      )}

      {!stats && !error && (
        <p className="text-sm text-muted-foreground">Loading…</p>
      )}

      {stats && (
        <>
          <section className="grid grid-cols-2 gap-4 md:grid-cols-5">
            {KPIS.map((kpi) => (
              <Kpi
                key={kpi.label}
                label={kpi.label}
                current={kpi.value(stats.current)}
                previous={kpi.value(stats.previous)}
                format={kpi.format}
              />
            ))}
          </section>

          <Card>
            <CardHeader>
              <CardTitle>Traffic</CardTitle>
            </CardHeader>
            <CardContent>
              <ChartContainer config={chartConfig} className="h-72 w-full">
                <LineChart data={stats.series} margin={{ top: 8, right: 12 }}>
                  <CartesianGrid vertical={false} />
                  <XAxis
                    dataKey="day"
                    tickLine={false}
                    axisLine={false}
                    tickMargin={8}
                    minTickGap={24}
                    tickFormatter={shortDay}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    width={40}
                    allowDecimals={false}
                  />
                  <ChartTooltip
                    content={
                      <ChartTooltipContent
                        labelFormatter={(value) => shortDay(String(value))}
                      />
                    }
                  />
                  <ChartLegend content={<ChartLegendContent />} />
                  {(['visitors', 'pageviews'] as const).map((key) => (
                    <Line
                      key={key}
                      dataKey={key}
                      type="monotone"
                      stroke={`var(--color-${key})`}
                      strokeWidth={2}
                      dot={false}
                      activeDot={{ r: 4 }}
                    />
                  ))}
                </LineChart>
              </ChartContainer>
            </CardContent>
          </Card>

          <section className="grid gap-4 md:grid-cols-2">
            {TABLES.map((table) => (
              <TopTable
                key={table.dim}
                title={table.title}
                rows={stats.tables[table.dim]}
                metric={table.metric}
                format={table.format}
              />
            ))}
          </section>
        </>
      )}
    </main>
  );
}
