import type { Unit } from '../shared/types';

const integerFormat = new Intl.NumberFormat();
const compactFormat = new Intl.NumberFormat(undefined, {
  notation: 'compact',
  maximumFractionDigits: 1,
});
const percentFormat = new Intl.NumberFormat(undefined, {
  style: 'percent',
  maximumFractionDigits: 1,
});
const regions = new Intl.DisplayNames(undefined, { type: 'region' });
const languages = new Intl.DisplayNames(undefined, { type: 'language' });

export const integer = (n: number) => integerFormat.format(Math.round(n));
export const compact = (n: number) => compactFormat.format(n);
export const percent = (n: number) => percentFormat.format(n);
export const decimal = (n: number) => n.toFixed(2);
export const ratio = (a: number, b: number) => (b ? a / b : 0);

export const duration = (ms: number) => {
  const seconds = Math.round(ms / 1000);
  return seconds < 60
    ? `${seconds}s`
    : `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, '0')}s`;
};

const displayName = (names: Intl.DisplayNames, code: string) => {
  try {
    return names.of(code) ?? code;
  } catch {
    return code;
  }
};

export const countryName = (code: string) => displayName(regions, code);
export const languageName = (code: string) => displayName(languages, code);

const keyDate = (key: string) =>
  new Date(
    key.length === 7
      ? `${key}-01T00:00:00Z`
      : key.length === 10
        ? `${key}T00:00:00Z`
        : `${key.replace(' ', 'T')}:00Z`,
  );

const SHORT: Record<Unit, Intl.DateTimeFormatOptions> = {
  hour: { hour: 'numeric' },
  day: { month: 'short', day: 'numeric' },
  month: { month: 'short', year: '2-digit' },
};

const LONG: Record<Unit, Intl.DateTimeFormatOptions> = {
  hour: { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric' },
  day: { weekday: 'short', month: 'short', day: 'numeric' },
  month: { month: 'long', year: 'numeric' },
};

export const bucketLabel = (key: string, unit: Unit, long = false) =>
  keyDate(key).toLocaleString(undefined, {
    timeZone: 'UTC',
    ...(long ? LONG : SHORT)[unit],
  });

export const dayLabel = (ms: number, year = false) =>
  new Date(ms).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(year && { year: 'numeric' }),
  });

export const ago = (ms: number, now: number) => {
  const seconds = Math.max(0, Math.round((now - ms) / 1000));
  if (seconds < 5) return 'now';
  if (seconds < 60) return `${seconds}s`;
  return `${Math.floor(seconds / 60)}m`;
};
