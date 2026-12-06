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
  'continent',
  'country',
  'region',
  'city',
  'browser',
  'os',
  'device',
  'screen',
  'viewport',
  'language',
  'color_scheme',
  'connection',
  'touch',
  'event',
  'prop',
] as const;
export type Dim = (typeof DIMS)[number];

export type VitalDim = Exclude<Dim, 'event' | 'prop'>;

export const VITALS = ['lcp', 'inp', 'cls', 'fcp', 'ttfb'] as const;
export type Vital = (typeof VITALS)[number];

export const THRESHOLDS: Record<Vital, [good: number, poor: number]> = {
  lcp: [2500, 4000],
  inp: [200, 500],
  cls: [0.1, 0.25],
  fcp: [1800, 3000],
  ttfb: [800, 1800],
};

export type VitalStat = { n: number; p75: number; good: number; poor: number };

export type VitalRow = { value: string; samples: number } & Partial<
  Record<Vital, VitalStat>
>;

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
