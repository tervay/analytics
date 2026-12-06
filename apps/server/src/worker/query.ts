import {
  type Activity,
  type Dim,
  type Filter,
  type MetricRow,
  type Metrics,
  type Point,
  type Realtime,
  type Scope,
  type Series,
  type Summary,
  THRESHOLDS,
  type Unit,
  type Vital,
  type VitalDim,
  type VitalRow,
  VITALS,
  type VitalStat,
} from '../shared/types';

type Bind = (value: unknown) => string;

const SEARCH = [
  'google.%',
  'bing.com',
  'duckduckgo.com',
  'search.yahoo.com',
  'yahoo.com',
  'baidu.com',
  'yandex.%',
  'ecosia.org',
  'search.brave.com',
  'kagi.com',
  'startpage.com',
  'qwant.com',
  'naver.com',
];
const SOCIAL = [
  'reddit.com',
  '%.reddit.com',
  'facebook.com',
  '%.facebook.com',
  'instagram.com',
  '%.instagram.com',
  't.co',
  'x.com',
  'twitter.com',
  'linkedin.com',
  'lnkd.in',
  'discord.com',
  'discordapp.com',
  'tiktok.com',
  'threads.net',
  'bsky.app',
  'news.ycombinator.com',
  'pinterest.com',
  'tumblr.com',
  'mastodon.social',
];
const VIDEO = [
  'youtube.com',
  'm.youtube.com',
  'youtu.be',
  'twitch.tv',
  'vimeo.com',
];

const matches = (column: string, patterns: string[]) =>
  patterns.map((p) => `${column} LIKE '${p}'`).join(' OR ');

const CHANNEL = `CASE
  WHEN entry IS NULL THEN NULL
  WHEN entry_medium LIKE '%paid%' OR entry_medium IN ('cpc', 'ppc', 'cpm', 'display') THEN 'Paid'
  WHEN entry_medium IN ('email', 'e-mail', 'newsletter') THEN 'Email'
  WHEN ${matches('entry_referrer', VIDEO)} THEN 'Video'
  WHEN ${matches('entry_referrer', SEARCH)} THEN 'Organic search'
  WHEN entry_medium = 'social' OR ${matches('entry_referrer', SOCIAL)} THEN 'Social'
  WHEN entry_referrer IS NOT NULL THEN 'Referral'
  ELSE 'Direct'
END`;

const COLUMNS: Record<Exclude<Dim, 'prop'>, string> = {
  path: 'path',
  entry: 'entry',
  exit: 'exit',
  title: 'title',
  hostname: 'hostname',
  referrer: 'referrer_domain',
  channel: CHANNEL,
  utm_source: 'utm_source',
  utm_medium: 'utm_medium',
  utm_campaign: 'utm_campaign',
  utm_term: 'utm_term',
  utm_content: 'utm_content',
  continent: 'continent',
  country: 'country',
  region: "country || '/' || region",
  city: "country || '/' || city",
  browser: 'browser',
  os: 'os',
  device: 'device',
  screen: 'screen',
  viewport: `CASE
  WHEN viewport IS NULL OR viewport = 0 THEN NULL
  WHEN viewport < 640 THEN '< 640px'
  WHEN viewport < 1024 THEN '640–1023px'
  WHEN viewport < 1440 THEN '1024–1439px'
  ELSE '≥ 1440px'
END`,
  language: 'language',
  color_scheme: 'color_scheme',
  connection: 'connection',
  touch: "CASE touch WHEN 1 THEN 'Touch' WHEN 0 THEN 'No touch' END",
  event: "CASE WHEN kind = 'event' THEN name END",
};

const SESSION_DIMS = new Set<Dim>(['event', 'prop']);
const JOINED_DIMS = new Set<Dim>(['entry', 'exit', 'channel']);

const needsJoin = (scope: Scope, dim?: Dim) =>
  [dim, ...scope.filters.map((f) => f.dim)].some(
    (d) => d && JOINED_DIMS.has(d),
  );

const source = (dim: Dim, table: string) =>
  dim === 'prop'
    ? {
        expr: "CASE WHEN kind = 'event' THEN name || ' · ' || j.key || ' = ' || j.value END",
        from: `${table}, json_each(${table}.props) AS j`,
      }
    : { expr: COLUMNS[dim], from: table };

const contains = (value: string) =>
  `%${value.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

const like = (expr: string, value: string, bind: Bind) =>
  `${expr} LIKE ${bind(contains(value))} ESCAPE '\\'`;

const predicate = ({ dim, op, value }: Filter, bind: Bind) => {
  const { expr, from } = source(dim, 'x');
  const positive =
    op === 'eq' || op === 'neq'
      ? `${expr} = ${bind(value)}`
      : like(expr, value, bind);
  const negate = op === 'neq' || op === 'nc';
  if (SESSION_DIMS.has(dim)) {
    return `session ${negate ? 'NOT IN' : 'IN'} (SELECT session FROM ${from} WHERE ${positive})`;
  }
  return negate ? `NOT COALESCE(${positive}, 0)` : positive;
};

const scoped = (
  { site, from, to, filters }: Scope,
  bind: Bind,
  join: boolean,
) => `
WITH e AS (
  SELECT * FROM events
  WHERE site = ${bind(site)} AND ts >= ${bind(from)} AND ts < ${bind(to)}
),
x AS (
  ${
    join
      ? `SELECT e.*, s.pageviews = 1 AS bounce, s.entry, s.exit, s.entry_referrer, s.entry_medium
  FROM e LEFT JOIN sessions s USING (session)`
      : 'SELECT * FROM e'
  }
),
y AS (
  SELECT * FROM x
  WHERE ${filters.map((f) => predicate(f, bind)).join(' AND ') || '1'}
)`;

const COUNTS = `
  COUNT(DISTINCT visitor) AS visitors,
  COALESCE(SUM(kind = 'pageview'), 0) AS pageviews,
  COALESCE(SUM(kind = 'event'), 0) AS events`;

const METRICS = `${COUNTS},
  COUNT(DISTINCT session) AS sessions,
  COUNT(DISTINCT CASE WHEN bounce THEN session END) AS bounces,
  COALESCE(SUM(engaged_ms), 0) AS engagedMs`;

const statement = (db: D1Database, build: (bind: Bind) => string) => {
  const params: unknown[] = [];
  const sql = build((value) => `?${params.push(value)}`);
  return db.prepare(sql).bind(...params);
};

export const previousScope = (scope: Scope): Scope => ({
  ...scope,
  from: 2 * scope.from - scope.to,
  to: scope.from,
});

const totals = (db: D1Database, scope: Scope) =>
  statement(
    db,
    (bind) => `${scoped(scope, bind, true)} SELECT ${METRICS} FROM y`,
  );

export async function summary(db: D1Database, scope: Scope): Promise<Summary> {
  const [current, previous] = await db.batch<Metrics>([
    totals(db, scope),
    totals(db, previousScope(scope)),
  ]);
  return {
    current: current!.results[0]!,
    previous: previous!.results[0]!,
  };
}

const FORMATS: Record<Unit, string> = {
  hour: '%Y-%m-%d %H:00',
  day: '%Y-%m-%d',
  month: '%Y-%m',
};

const bucketKey = (cursor: Date, unit: Unit) => {
  const iso = cursor.toISOString();
  if (unit === 'hour') return `${iso.slice(0, 10)} ${iso.slice(11, 13)}:00`;
  return iso.slice(0, unit === 'day' ? 10 : 7);
};

export function buckets(from: number, to: number, tz: number, unit: Unit) {
  const offset = tz * 60_000;
  const cursor = new Date(from + offset);
  if (unit === 'month') cursor.setUTCDate(1);
  cursor.setUTCHours(unit === 'hour' ? cursor.getUTCHours() : 0, 0, 0, 0);
  const keys: string[] = [];
  while (cursor.getTime() < to + offset) {
    keys.push(bucketKey(cursor, unit));
    if (unit === 'hour') cursor.setUTCHours(cursor.getUTCHours() + 1);
    else if (unit === 'day') cursor.setUTCDate(cursor.getUTCDate() + 1);
    else cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return keys;
}

const EMPTY: Metrics = {
  visitors: 0,
  pageviews: 0,
  sessions: 0,
  bounces: 0,
  engagedMs: 0,
  events: 0,
};

const bucketed = (db: D1Database, scope: Scope, tz: number, unit: Unit) =>
  statement(
    db,
    (bind) => `${scoped(scope, bind, true)}
    SELECT strftime('${FORMATS[unit]}', (ts + ${bind(tz * 60_000)}) / 1000, 'unixepoch') AS t, ${METRICS}
    FROM y GROUP BY 1`,
  );

const fill = (keys: string[], rows: Point[]) => {
  const byKey = new Map(rows.map((row) => [row.t, row]));
  return keys.map((t) => byKey.get(t) ?? { t, ...EMPTY });
};

export async function series(
  db: D1Database,
  scope: Scope,
  tz: number,
  unit: Unit,
): Promise<Series> {
  const prev = previousScope(scope);
  const [current, previous] = await db.batch<Point>([
    bucketed(db, scope, tz, unit),
    bucketed(db, prev, tz, unit),
  ]);
  return {
    current: fill(buckets(scope.from, scope.to, tz, unit), current!.results),
    previous: fill(buckets(prev.from, prev.to, tz, unit), previous!.results),
  };
}

export async function metrics(
  db: D1Database,
  scope: Scope,
  dim: Dim,
  limit: number,
  search?: string,
): Promise<MetricRow[]> {
  const { expr, from } = source(dim, 'y');
  const order = SESSION_DIMS.has(dim) ? 'events' : 'visitors';
  const { results } = await statement(
    db,
    (bind) => `${scoped(scope, bind, needsJoin(scope, dim))}
    SELECT ${expr} AS value, ${COUNTS}
    FROM ${from}
    WHERE ${expr} IS NOT NULL${search ? ` AND ${like(expr, search, bind)}` : ''}
    GROUP BY 1
    ORDER BY ${order} DESC, pageviews DESC, 1
    LIMIT ${bind(limit)}`,
  ).all<MetricRow>();
  return results;
}

const unpivot = (vital: Vital) => {
  const [good, poor] = THRESHOLDS[vital];
  return `SELECT value, '${vital}' AS vital, ${vital} AS v, ${vital} <= ${good} AS good, ${vital} > ${poor} AS poor
    FROM pv WHERE ${vital} IS NOT NULL AND value IN (SELECT value FROM top)`;
};

export async function vitals(
  db: D1Database,
  scope: Scope,
  limit: number,
  dim?: VitalDim,
): Promise<VitalRow[]> {
  const expr = dim ? COLUMNS[dim] : "''";
  const { results } = await statement(
    db,
    (bind) => `${scoped(scope, bind, needsJoin(scope, dim))},
    pv AS (
      SELECT ${expr} AS value, ${VITALS.join(', ')} FROM y
      WHERE kind = 'pageview' AND ${expr} IS NOT NULL AND COALESCE(${VITALS.join(', ')}) IS NOT NULL
    ),
    top AS (SELECT value, COUNT(*) AS samples FROM pv GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT ${bind(limit)}),
    r AS (
      SELECT value, vital, v,
        ROW_NUMBER() OVER (g ORDER BY v) AS i,
        COUNT(*) OVER g AS n,
        SUM(good) OVER g AS good,
        SUM(poor) OVER g AS poor
      FROM (${VITALS.map(unpivot).join(' UNION ALL ')})
      WINDOW g AS (PARTITION BY value, vital)
    )
    SELECT value, samples, vital, n, v AS p75, good, poor
    FROM r JOIN top USING (value)
    WHERE i = (3 * n + 3) / 4
    ORDER BY samples DESC, value`,
  ).all<{ value: string; samples: number; vital: Vital } & VitalStat>();
  const rows = new Map<string, VitalRow>();
  for (const { value, samples, vital, ...stat } of results) {
    const row = rows.get(value) ?? { value, samples };
    row[vital] = stat;
    rows.set(value, row);
  }
  return [...rows.values()];
}

const REALTIME_MINUTES = 30;
const ACTIVE_MS = 5 * 60_000;

export async function realtime(
  db: D1Database,
  site: string,
  now: number,
): Promise<Realtime> {
  const from = now - REALTIME_MINUTES * 60_000;
  const [active, minutes, recent] = await Promise.all([
    db
      .prepare(
        'SELECT COUNT(DISTINCT visitor) AS n FROM events WHERE site = ? AND ts >= ?',
      )
      .bind(site, now - ACTIVE_MS)
      .first<number>('n'),
    db
      .prepare(
        `SELECT MIN(CAST((ts - ?2) / 60000 AS INTEGER), ${REALTIME_MINUTES - 1}) AS m,
          COALESCE(SUM(kind = 'pageview'), 0) AS pageviews,
          COUNT(DISTINCT visitor) AS visitors
        FROM events WHERE site = ?1 AND ts >= ?2 GROUP BY 1`,
      )
      .bind(site, from)
      .all<{ m: number; pageviews: number; visitors: number }>(),
    db
      .prepare(
        `SELECT ts, kind, name, path, title, referrer_domain AS referrer, country, browser, device, props
        FROM events WHERE site = ? AND ts >= ? ORDER BY ts DESC LIMIT 50`,
      )
      .bind(site, from)
      .all<Activity>(),
  ]);
  const byMinute = new Map(minutes.results.map((row) => [row.m, row]));
  return {
    active: active ?? 0,
    minutes: Array.from({ length: REALTIME_MINUTES }, (_, i) => ({
      pageviews: byMinute.get(i)?.pageviews ?? 0,
      visitors: byMinute.get(i)?.visitors ?? 0,
    })),
    recent: recent.results,
  };
}
