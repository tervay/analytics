import type { PageviewPayload } from '@tervay/analytics';
import { env } from 'cloudflare:test';

import worker from '../src/worker';

export const CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const CF = {
  country: 'US',
  region: 'California',
  city: 'San Jose',
  continent: 'NA',
  timezone: 'America/Los_Angeles',
};

export const call = (request: Request) =>
  worker.fetch(request as Request<unknown, IncomingRequestCfProperties>, env);

export const send = (
  payload: unknown,
  {
    origin = 'https://reca.lc',
    ua = CHROME_UA,
    ip = crypto.randomUUID(),
    body = JSON.stringify(payload),
  }: { origin?: string; ua?: string; ip?: string; body?: string } = {},
) =>
  call(
    new Request('https://a.reca.lc/api/e', {
      method: 'POST',
      body,
      headers: { Origin: origin, 'User-Agent': ua, 'CF-Connecting-IP': ip },
      cf: CF,
    }),
  );

export const pageview = (
  overrides: Partial<PageviewPayload> = {},
): PageviewPayload => ({
  kind: 'pageview',
  site: 'recalc',
  id: crypto.randomUUID(),
  hostname: 'reca.lc',
  path: '/belt',
  referrer: 'https://www.google.com/search?q=secret',
  utm: { source: 'news' },
  screen: '1920x1080',
  viewport: 1200,
  language: 'en-US',
  colorScheme: 'dark',
  touch: false,
  ...overrides,
});

export const countEvents = () =>
  env.DB.prepare('SELECT COUNT(*) AS n FROM events').first<number>('n');
