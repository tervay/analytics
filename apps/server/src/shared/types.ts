export const RANGES = [7, 30, 90, 365] as const;
export type Range = (typeof RANGES)[number];

export const TABLE_DIMS = [
  'path',
  'referrer',
  'country',
  'browser',
  'device',
  'event',
  'prop',
] as const;
export type TableDim = (typeof TABLE_DIMS)[number];

export type Metrics = {
  visitors: number;
  pageviews: number;
  sessions: number;
  bounces: number;
  engagedMs: number;
  events: number;
};

export type TableRow = { value: string } & Metrics;

export type Stats = {
  current: Metrics;
  previous: Metrics;
  series: { day: string; visitors: number; pageviews: number }[];
  tables: Record<TableDim, TableRow[]>;
};
