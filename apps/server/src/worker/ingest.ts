import type { EngagePayload } from '@tervay/analytics';
import { isbot } from 'isbot';

import { SITES } from '../shared/sites';
import { payloadSchema } from './schema';
import { parseUserAgent } from './ua';
import {
  DAY_MS,
  monthlySalt,
  sessionFor,
  utcMonth,
  visitorHash,
} from './visitor';

const MAX_BODY = 4096;

const status = (code: number) => new Response(null, { status: code });

const hostnameOf = (url: string) => {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
};

export const stripQuery = (path: string) => path.split(/[?#]/, 1)[0] ?? '';

const parseReferrer = (raw: string) => {
  try {
    const url = new URL(raw);
    return {
      referrer: url.hostname + url.pathname,
      referrer_domain: url.hostname.replace(/^www\./, ''),
    };
  } catch {
    return { referrer: null, referrer_domain: null };
  }
};

const engage = (db: D1Database, payload: EngagePayload, now: number) =>
  db
    .prepare(
      `UPDATE events SET
        engaged_ms = engaged_ms + ?1,
        scroll = MAX(scroll, ?2),
        lcp = COALESCE(?3, lcp),
        inp = COALESCE(?4, inp),
        cls = COALESCE(?5, cls),
        fcp = COALESCE(?6, fcp),
        ttfb = COALESCE(?7, ttfb),
        title = COALESCE(?8, title)
      WHERE id = ?9 AND site = ?10 AND kind = 'pageview' AND ts > ?11`,
    )
    .bind(
      payload.engagedMs,
      payload.scroll,
      payload.vitals?.lcp ?? null,
      payload.vitals?.inp ?? null,
      payload.vitals?.cls ?? null,
      payload.vitals?.fcp ?? null,
      payload.vitals?.ttfb ?? null,
      payload.title ?? null,
      payload.id,
      payload.site,
      now - DAY_MS,
    )
    .run();

export const insert = (db: D1Database, row: Record<string, unknown>) => {
  const columns = Object.keys(row);
  return db
    .prepare(
      `INSERT OR IGNORE INTO events (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
    )
    .bind(...Object.values(row).map((value) => value ?? null))
    .run();
};

export const recordSession = (
  db: D1Database,
  pageview: {
    session: string;
    path: string;
    referrer_domain: string | null;
    utm_medium?: string | null;
  },
) =>
  db
    .prepare(
      `INSERT INTO sessions (session, pageviews, entry, exit, entry_referrer, entry_medium)
      VALUES (?1, 1, ?2, ?2, ?3, LOWER(?4))
      ON CONFLICT (session) DO UPDATE SET pageviews = pageviews + 1, exit = excluded.exit`,
    )
    .bind(
      pageview.session,
      pageview.path,
      pageview.referrer_domain,
      pageview.utm_medium ?? null,
    );

const ORIGINS = new Set([...SITES.values()].flat());

export async function ingest(request: Request, env: Env): Promise<Response> {
  const response = await record(request, env);
  const origin = request.headers.get('Origin') ?? '';
  if (ORIGINS.has(hostnameOf(origin))) {
    response.headers.set('Access-Control-Allow-Origin', origin);
    response.headers.set('Vary', 'Origin');
  }
  return response;
}

async function record(request: Request, env: Env): Promise<Response> {
  if (Number(request.headers.get('Content-Length')) > MAX_BODY) {
    return status(413);
  }
  const body = await request.text();
  if (body.length > MAX_BODY) return status(413);

  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return status(400);
  }
  const parsed = payloadSchema.safeParse(json);
  if (!parsed.success) return status(400);
  const payload = parsed.data;

  const hostnames = SITES.get(payload.site);
  if (!hostnames) return status(400);
  if (!hostnames.includes(hostnameOf(request.headers.get('Origin') ?? ''))) {
    return status(403);
  }

  const ua = request.headers.get('User-Agent') ?? '';
  if (!ua || isbot(ua)) return status(204);

  const ip = request.headers.get('CF-Connecting-IP') ?? '';
  const { success } = await env.LIMITER.limit({ key: ip });
  if (!success) return status(429);

  const now = Date.now();
  const salt = await monthlySalt(env.DB, utcMonth(now));
  const visitor = await visitorHash(salt, payload.site, ip, ua);

  if (payload.kind === 'engage') {
    await engage(env.DB, payload, now);
    return status(204);
  }

  const cf = request.cf;
  const context = {
    site: payload.site,
    ts: now,
    kind: payload.kind,
    visitor,
    session: await sessionFor(env.DB, visitor, now),
    path: stripQuery(payload.path),
    country: cf?.country,
    region: cf?.region,
    city: cf?.city,
    continent: cf?.continent,
    timezone: cf?.timezone,
    ...parseUserAgent(ua),
  };

  if (payload.kind === 'event') {
    await insert(env.DB, {
      ...context,
      id: crypto.randomUUID(),
      name: payload.name,
      props: payload.props ? JSON.stringify(payload.props) : null,
    });
    return status(204);
  }

  const row = {
    ...context,
    id: payload.id,
    hostname: payload.hostname,
    title: payload.title,
    ...parseReferrer(payload.referrer),
    utm_source: payload.utm.source,
    utm_medium: payload.utm.medium,
    utm_campaign: payload.utm.campaign,
    utm_term: payload.utm.term,
    utm_content: payload.utm.content,
    screen: payload.screen,
    viewport: payload.viewport,
    language: payload.language,
    color_scheme: payload.colorScheme,
    connection: payload.connection,
    touch: payload.touch ? 1 : 0,
  };
  const { meta } = await insert(env.DB, row);
  if (meta.changes) await recordSession(env.DB, row).run();
  return status(204);
}
