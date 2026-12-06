import type { Dim, Op } from '../shared/types';
import { countryName, languageName } from './format';

export const DIM_LABELS: Record<Dim, string> = {
  path: 'Path',
  entry: 'Entry page',
  exit: 'Exit page',
  title: 'Title',
  hostname: 'Hostname',
  referrer: 'Referrer',
  channel: 'Channel',
  utm_source: 'UTM source',
  utm_medium: 'UTM medium',
  utm_campaign: 'UTM campaign',
  utm_term: 'UTM term',
  utm_content: 'UTM content',
  continent: 'Continent',
  country: 'Country',
  region: 'Region',
  city: 'City',
  browser: 'Browser',
  os: 'OS',
  device: 'Device',
  screen: 'Screen',
  viewport: 'Viewport',
  language: 'Language',
  color_scheme: 'Color scheme',
  connection: 'Connection',
  touch: 'Touch',
  event: 'Event',
  prop: 'Event property',
};

export const DIM_GROUPS: [string, Dim[]][] = [
  ['Page', ['path', 'entry', 'exit', 'title', 'hostname']],
  [
    'Source',
    [
      'referrer',
      'channel',
      'utm_source',
      'utm_medium',
      'utm_campaign',
      'utm_term',
      'utm_content',
    ],
  ],
  ['Location', ['continent', 'country', 'region', 'city']],
  [
    'Technology',
    [
      'browser',
      'os',
      'device',
      'screen',
      'viewport',
      'language',
      'color_scheme',
      'connection',
      'touch',
    ],
  ],
  ['Events', ['event', 'prop']],
];

export const OP_LABELS: Record<Op, string> = {
  eq: 'is',
  neq: 'is not',
  c: 'contains',
  nc: 'excludes',
};

export type Tab = { dim: Dim; label: string; prefix?: string };

const CONTINENTS: Record<string, string> = {
  AF: 'Africa',
  AN: 'Antarctica',
  AS: 'Asia',
  EU: 'Europe',
  NA: 'North America',
  OC: 'Oceania',
  SA: 'South America',
};

export const display = (dim: Dim, value: string, prefix?: string) => {
  if (prefix && value.startsWith(prefix))
    return { label: value.slice(prefix.length) };
  if (dim === 'country') return { label: countryName(value), code: value };
  if (dim === 'region' || dim === 'city') {
    const split = value.indexOf('/');
    return { label: value.slice(split + 1), code: value.slice(0, split) };
  }
  if (dim === 'language') return { label: languageName(value) };
  if (dim === 'continent') return { label: CONTINENTS[value] ?? value };
  if (dim === 'device' || dim === 'color_scheme')
    return { label: value.charAt(0).toUpperCase() + value.slice(1) };
  return { label: value };
};
