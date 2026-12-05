export const DIMS = [
  'path',
  'entry',
  'exit',
  'title',
  'hostname',
  'referrer',
  'channel',
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'country',
  'region',
  'city',
  'browser',
  'os',
  'device',
  'screen',
  'language',
  'event',
  'prop',
] as const;
export type Dim = (typeof DIMS)[number];

export const OPS = ['eq', 'neq', 'c', 'nc'] as const;
export type Op = (typeof OPS)[number];

export type Filter = { dim: Dim; op: Op; value: string };

export const UNITS = ['hour', 'day', 'month'] as const;
export type Unit = (typeof UNITS)[number];

export type Scope = {
  site: string;
  from: number;
  to: number;
  filters: Filter[];
};

export type Metrics = {
  visitors: number;
  pageviews: number;
  sessions: number;
  bounces: number;
  engagedMs: number;
  events: number;
};

export type Summary = { current: Metrics; previous: Metrics };

export type Point = { t: string } & Metrics;

export type Series = { current: Point[]; previous: Point[] };

export type MetricRow = {
  value: string;
  visitors: number;
  pageviews: number;
  events: number;
};

export type Activity = {
  ts: number;
  kind: 'pageview' | 'event';
  name: string | null;
  path: string;
  title: string | null;
  referrer: string | null;
  country: string | null;
  browser: string | null;
  device: string | null;
  props: string | null;
};

export type Realtime = {
  active: number;
  minutes: { pageviews: number; visitors: number }[];
  recent: Activity[];
};
