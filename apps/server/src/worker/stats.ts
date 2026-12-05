import {
  type Metrics,
  type Stats,
  TABLE_DIMS,
  type TableDim,
  type TableRow,
} from '../shared/types';
import { DAY_MS, utcDay } from './visitor';

const DIM_EXPRESSIONS = {
  total: "''",
  path: 'x.path',
  entry: 'x.entry',
  exit: 'x.exit',
  referrer: 'x.referrer_domain',
  utm_source: 'x.utm_source',
  utm_medium: 'x.utm_medium',
  utm_campaign: 'x.utm_campaign',
  utm_term: 'x.utm_term',
  utm_content: 'x.utm_content',
  country: 'x.country',
  region: "x.country || '/' || x.region",
  city: "x.city || ', ' || x.country",
  browser: 'x.browser',
  os: 'x.os',
  device: 'x.device',
  screen: 'x.screen',
  language: 'x.language',
  event: "CASE WHEN x.kind = 'event' THEN x.name END",
} as const;

type Dim = keyof typeof DIM_EXPRESSIONS | 'prop';

const ALL_DIMS = [...Object.keys(DIM_EXPRESSIONS), 'prop'] as Dim[];

const BASE = `
WITH e AS (
  SELECT *, date(ts / 1000, 'unixepoch') AS day
  FROM events WHERE site = ?1 AND ts >= ?2 AND ts < ?3
),
pv AS (
  SELECT session, path,
    ROW_NUMBER() OVER (PARTITION BY session ORDER BY ts) AS rn_first,
    ROW_NUMBER() OVER (PARTITION BY session ORDER BY ts DESC) AS rn_last
  FROM e WHERE kind = 'pageview'
),
s AS (
  SELECT session,
    COUNT(*) = 1 AS bounce,
    MAX(CASE WHEN rn_first = 1 THEN path END) AS entry,
    MAX(CASE WHEN rn_last = 1 THEN path END) AS exit
  FROM pv GROUP BY session
),
x AS (SELECT e.*, s.bounce, s.entry, s.exit FROM e LEFT JOIN s USING (session))`;

const METRICS = `
  COUNT(DISTINCT x.visitor) AS visitors,
  SUM(x.kind = 'pageview') AS pageviews,
  COUNT(DISTINCT x.session) AS sessions,
  COUNT(DISTINCT CASE WHEN x.bounce THEN x.session END) AS bounces,
  SUM(x.engaged_ms) AS engaged_ms,
  SUM(x.kind = 'event') AS events`;

const DIM_VALUE = `CASE d.value ${Object.entries(DIM_EXPRESSIONS)
  .map(([dim, expr]) => `WHEN '${dim}' THEN ${expr}`)
  .join(' ')} END`;

const AGGREGATE = `
SELECT x.day, d.value AS dim, ${DIM_VALUE} AS value, ${METRICS}
FROM x, json_each(?4) AS d
WHERE (${DIM_VALUE}) IS NOT NULL
GROUP BY 1, 2, 3
UNION ALL
SELECT x.day, 'prop', x.name || ':' || j.key || '=' || j.value, ${METRICS}
FROM x, json_each(x.props) AS j
WHERE x.kind = 'event' AND EXISTS (SELECT 1 FROM json_each(?4) WHERE value = 'prop')
GROUP BY 1, 2, 3`;

type AggregateRow = {
  day: string;
  dim: string;
  value: string;
  visitors: number;
  pageviews: number;
  sessions: number;
  bounces: number;
  engaged_ms: number;
  events: number;
};

const dayStart = (day: string) => Date.parse(`${day}T00:00:00Z`);

export async function rollup(db: D1Database, site: string, now: number) {
  const today = utcDay(now);
  const lastRolled = await db
    .prepare('SELECT MAX(day) AS day FROM daily_stats WHERE site = ?')
    .bind(site)
    .first<string | null>('day');
  const firstEvent = await db
    .prepare('SELECT MIN(ts) AS ts FROM events WHERE site = ?')
    .bind(site)
    .first<number | null>('ts');
  if (firstEvent === null) return;
  const from = lastRolled ? dayStart(lastRolled) : dayStart(utcDay(firstEvent));
  const to = dayStart(today);
  if (from >= to) return;
  await db.batch([
    db
      .prepare(
        'DELETE FROM daily_stats WHERE site = ? AND day >= ? AND day < ?',
      )
      .bind(site, utcDay(from), today),
    db
      .prepare(
        `${BASE}
        INSERT INTO daily_stats (site, day, dim, value, visitors, pageviews, sessions, bounces, engaged_ms, events)
        SELECT ?1, * FROM (${AGGREGATE})`,
      )
      .bind(site, from, to, JSON.stringify(ALL_DIMS)),
  ]);
}

const emptyMetrics = (): Metrics => ({
  visitors: 0,
  pageviews: 0,
  sessions: 0,
  bounces: 0,
  engagedMs: 0,
  events: 0,
});

const addInto = (target: Metrics, row: AggregateRow) => {
  target.visitors += row.visitors;
  target.pageviews += row.pageviews;
  target.sessions += row.sessions;
  target.bounces += row.bounces;
  target.engagedMs += row.engaged_ms;
  target.events += row.events;
};

const TOP_N = 10;

export async function getStats(
  db: D1Database,
  site: string,
  days: number,
  now: number,
): Promise<Stats> {
  const start = utcDay(now - (days - 1) * DAY_MS);
  const prevStart = utcDay(now - (2 * days - 1) * DAY_MS);
  const lastRolled = await db
    .prepare('SELECT MAX(day) AS day FROM daily_stats WHERE site = ?')
    .bind(site)
    .first<string | null>('day');
  const rawStart =
    lastRolled && lastRolled >= prevStart
      ? utcDay(dayStart(lastRolled) + DAY_MS)
      : prevStart;
  const dims: Dim[] = ['total', ...TABLE_DIMS];

  const [stored, raw] = await db.batch<AggregateRow>([
    db
      .prepare(
        `SELECT day, dim, value, visitors, pageviews, sessions, bounces, engaged_ms, events
        FROM daily_stats
        WHERE site = ? AND day >= ? AND day < ?
          AND (dim = 'total' OR (day >= ? AND dim IN (${TABLE_DIMS.map(() => '?').join(', ')})))`,
      )
      .bind(site, prevStart, rawStart, start, ...TABLE_DIMS),
    db
      .prepare(`${BASE}\n${AGGREGATE}`)
      .bind(site, dayStart(rawStart), now + 1, JSON.stringify(dims)),
  ]);
  const rows = [...(stored?.results ?? []), ...(raw?.results ?? [])];

  const current = emptyMetrics();
  const previous = emptyMetrics();
  const daily = new Map<string, Metrics>();
  const tables = new Map<string, Map<string, TableRow>>();

  for (const row of rows) {
    if (row.dim === 'total') {
      addInto(row.day >= start ? current : previous, row);
      const day = daily.get(row.day) ?? emptyMetrics();
      addInto(day, row);
      daily.set(row.day, day);
      continue;
    }
    if (row.day < start) continue;
    const table = tables.get(row.dim) ?? new Map<string, TableRow>();
    const entry = table.get(row.value) ?? {
      value: row.value,
      ...emptyMetrics(),
    };
    addInto(entry, row);
    table.set(row.value, entry);
    tables.set(row.dim, table);
  }

  const series = Array.from({ length: days }, (_, i) => {
    const day = utcDay(dayStart(start) + i * DAY_MS);
    const metrics = daily.get(day);
    return {
      day,
      visitors: metrics?.visitors ?? 0,
      pageviews: metrics?.pageviews ?? 0,
    };
  });

  const top = (dim: TableDim) => {
    const key = dim === 'event' || dim === 'prop' ? 'events' : 'visitors';
    return [...(tables.get(dim)?.values() ?? [])]
      .sort((a, b) => b[key] - a[key])
      .slice(0, TOP_N);
  };

  return {
    current,
    previous,
    series,
    tables: Object.fromEntries(
      TABLE_DIMS.map((dim) => [dim, top(dim)]),
    ) as Record<TableDim, TableRow[]>,
  };
}
