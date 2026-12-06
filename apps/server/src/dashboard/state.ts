import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';

import { SITES } from '../shared/sites';
import {
  DIMS,
  type Filter,
  OPS,
  type Scope,
  UNITS,
  type Unit,
} from '../shared/types';
import { dayLabel } from './format';

export const SITE_IDS = [...SITES.keys()];

const DAY_MS = 86_400_000;

export const PRESETS = {
  today: 'Today',
  yesterday: 'Yesterday',
  '24h': 'Last 24 hours',
  week: 'This week',
  '7d': 'Last 7 days',
  month: 'This month',
  '30d': 'Last 30 days',
  '90d': 'Last 90 days',
  year: 'This year',
  '12m': 'Last 12 months',
} as const;
export type Preset = keyof typeof PRESETS;

const VIEWS = ['overview', 'vitals', 'realtime'] as const;
export type View = (typeof VIEWS)[number];

export type State = {
  site: string;
  view: View;
  range: string;
  unit: Unit | null;
  compare: boolean;
  filters: Filter[];
};

const DEFAULT_RANGE: Preset = '30d';

const isOneOf = <T extends string>(
  list: readonly T[],
  value: unknown,
): value is T => list.includes(value as T);

const parseFilter = (raw: string): Filter[] => {
  const [dim, op, ...rest] = raw.split(':');
  return isOneOf(DIMS, dim) && isOneOf(OPS, op)
    ? [{ dim, op, value: rest.join(':') }]
    : [];
};

const parse = (search: string): State => {
  const params = new URLSearchParams(search);
  const site = params.get('site');
  const unit = params.get('unit');
  const view = params.get('view');
  return {
    site: site && SITES.has(site) ? site : (SITE_IDS[0] ?? ''),
    view: isOneOf(VIEWS, view) ? view : 'overview',
    range: params.get('range') ?? DEFAULT_RANGE,
    unit: isOneOf(UNITS, unit) ? unit : null,
    compare: params.get('compare') !== '0',
    filters: params.getAll('f').flatMap(parseFilter),
  };
};

const serialize = (state: State) => {
  const params = new URLSearchParams({ site: state.site });
  if (state.view !== 'overview') params.set('view', state.view);
  if (state.range !== DEFAULT_RANGE) params.set('range', state.range);
  if (state.unit) params.set('unit', state.unit);
  if (!state.compare) params.set('compare', '0');
  for (const f of state.filters)
    params.append('f', `${f.dim}:${f.op}:${f.value}`);
  return `?${params}`;
};

const subscribe = (onChange: () => void) => {
  addEventListener('popstate', onChange);
  return () => removeEventListener('popstate', onChange);
};

export function useAppState() {
  const search = useSyncExternalStore(subscribe, () => location.search);
  const state = useMemo(() => parse(search), [search]);
  const update = useCallback((patch: Partial<State>) => {
    history.pushState(
      null,
      '',
      serialize({ ...parse(location.search), ...patch }),
    );
    dispatchEvent(new PopStateEvent('popstate'));
  }, []);
  return [state, update] as const;
}

export function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

const startOfDay = (ms: number) => {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
};

const addDays = (d: Date, n: number) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

export const dateKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const parseKey = (key: string) => {
  const [y = 0, m = 1, d = 1] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

const CUSTOM = /^(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})$/;

export const customRange = (start: string, end: string) => `${start}..${end}`;

const HOURLY_REFRESH_MS = 31 * DAY_MS;

export function resolveRange(range: string, now: number) {
  const exact = exactRange(range, now);
  return exact.to === minuteEnd(now) &&
    exact.to - exact.from > HOURLY_REFRESH_MS
    ? { ...exact, to: new Date(now).setMinutes(60, 0, 0) }
    : exact;
}

const minuteEnd = (now: number) => Math.ceil(now / 60_000) * 60_000;

function exactRange(range: string, now: number) {
  const today = startOfDay(now);
  const end = minuteEnd(now);
  const since = (from: Date) => ({ from: +from, to: end });
  const custom = CUSTOM.exec(range);
  if (custom?.[1] && custom[2]) {
    const from = parseKey(custom[1]);
    const to = Math.min(+addDays(parseKey(custom[2]), 1), end);
    return { from: +from, to: Math.max(to, +from + 60_000) };
  }
  switch (range as Preset) {
    case 'today':
      return since(today);
    case 'yesterday':
      return { from: +addDays(today, -1), to: +today };
    case '24h':
      return { from: end - DAY_MS, to: end };
    case 'week':
      return since(addDays(today, -((today.getDay() + 6) % 7)));
    case '7d':
      return since(addDays(today, -6));
    case 'month':
      return since(new Date(today.getFullYear(), today.getMonth(), 1));
    case '90d':
      return since(addDays(today, -89));
    case 'year':
      return since(new Date(today.getFullYear(), 0, 1));
    case '12m':
      return since(new Date(today.getFullYear(), today.getMonth() - 11, 1));
    default:
      return since(addDays(today, -29));
  }
}

export const rangeLabel = (range: string) =>
  range in PRESETS ? PRESETS[range as Preset] : 'Custom range';

export const spanLabel = (from: number, to: number) => {
  const last = to - 1;
  const year = new Date(from).getFullYear() !== new Date(last).getFullYear();
  const first = dayLabel(from, year);
  const final = dayLabel(last, year);
  return first === final ? first : `${first} – ${final}`;
};

export function stepRange(from: number, to: number, direction: -1 | 1) {
  const start = startOfDay(from);
  const days = Math.round((+startOfDay(to - 1) - +start) / DAY_MS) + 1;
  const first = addDays(start, direction * days);
  return customRange(dateKey(first), dateKey(addDays(first, days - 1)));
}

export const defaultUnit = (from: number, to: number): Unit =>
  to - from <= 2 * DAY_MS
    ? 'hour'
    : to - from <= 120 * DAY_MS
      ? 'day'
      : 'month';

export const unitAllowed = (unit: Unit, from: number, to: number) =>
  unit === 'hour'
    ? to - from <= 31 * DAY_MS
    : unit === 'month'
      ? to - from >= 60 * DAY_MS
      : true;

export const withFilter = (filters: Filter[], filter: Filter) =>
  filters.some(
    (f) =>
      f.dim === filter.dim && f.op === filter.op && f.value === filter.value,
  )
    ? filters
    : [...filters, filter];

export const scopeOf = (state: State, now: number): Scope => ({
  site: state.site,
  ...resolveRange(state.range, now),
  filters: state.filters,
});
