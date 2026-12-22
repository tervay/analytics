import { z } from 'zod';

import { SITES } from '../shared/sites';
import { DIMS, OPS, UNITS } from '../shared/types';
import { authorized } from './auth';
import { ingest } from './ingest';
import { buckets, metrics, realtime, series, summary, vitals } from './query';
import { dropExpiredSalts } from './visitor';

export { ServerEvents } from './server-events';

const MAX_RANGE_MS = 400 * 86_400_000;
const MAX_BUCKETS = 1000;

const filters = z
  .string()
  .transform((raw, ctx) => {
    try {
      return JSON.parse(raw) as unknown;
    } catch {
      ctx.addIssue({ code: 'custom', message: 'invalid filters' });
      return z.NEVER;
    }
  })
  .pipe(
    z
      .array(
        z.object({
          dim: z.enum(DIMS),
          op: z.enum(OPS),
          value: z.string().max(500),
        }),
      )
      .max(20),
  );

const site = z.string().refine((id) => SITES.has(id));

const scope = z.object({
  site,
  from: z.coerce.number().int().min(0),
  to: z.coerce.number().int(),
  filters: filters.default([]),
});

const validRange = (q: { from: number; to: number }) =>
  q.from < q.to && q.to - q.from <= MAX_RANGE_MS;

type Route = (url: URL, db: D1Database) => Promise<Response>;

const handle =
  <S extends z.ZodType>(
    schema: S,
    run: (query: z.output<S>, db: D1Database) => Promise<unknown>,
  ): Route =>
  async (url, db) => {
    const query = schema.safeParse(Object.fromEntries(url.searchParams));
    return query.success
      ? Response.json(await run(query.data, db))
      : new Response(null, { status: 400 });
  };

const DAY_S = 86_400;

const maxAge = (to: number) => {
  const left = Math.ceil((to - Date.now()) / 1000);
  return left > 0 ? Math.min(left, DAY_S) : DAY_S;
};

const cached =
  (route: Route): Route =>
  async (url, db) => {
    const hit = await caches.default.match(url);
    if (hit) return hit;
    const response = await route(url, db);
    if (response.ok) {
      const to = Number(url.searchParams.get('to'));
      response.headers.set('Cache-Control', `max-age=${maxAge(to)}`);
      await caches.default.put(url, response.clone());
    }
    return response;
  };

const API: Record<string, Route> = {
  '/api/summary': cached(
    handle(scope.refine(validRange), (q, db) => summary(db, q)),
  ),
  '/api/series': cached(
    handle(
      scope
        .extend({
          tz: z.coerce.number().int().min(-840).max(840).default(0),
          unit: z.enum(UNITS),
        })
        .refine(validRange)
        .refine(
          (q) => buckets(q.from, q.to, q.tz, q.unit).length <= MAX_BUCKETS,
        ),
      (q, db) => series(db, q, q.tz, q.unit),
    ),
  ),
  '/api/metrics': cached(
    handle(
      scope
        .extend({
          dim: z.enum(DIMS),
          limit: z.coerce.number().int().min(1).max(500).default(10),
          search: z.string().max(200).optional(),
        })
        .refine(validRange),
      (q, db) => metrics(db, q, q.dim, q.limit, q.search),
    ),
  ),
  '/api/vitals': cached(
    handle(
      scope
        .extend({
          dim: z.enum(DIMS).exclude(['event', 'prop']).optional(),
          limit: z.coerce.number().int().min(1).max(500).default(10),
        })
        .refine(validRange),
      (q, db) => vitals(db, q, q.limit, q.dim),
    ),
  ),
  '/api/realtime': handle(z.object({ site }), (q, db) =>
    realtime(db, q.site, Date.now()),
  ),
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/e') {
      return request.method === 'POST'
        ? ingest(request, env)
        : new Response(null, { status: 405 });
    }
    if (!(await authorized(request, env))) {
      return new Response('Unauthorized', { status: 401 });
    }
    const route = API[url.pathname];
    return route ? route(url, env.DB) : new Response(null, { status: 404 });
  },

  async scheduled(controller, env) {
    await dropExpiredSalts(env.DB, controller.scheduledTime);
  },
} satisfies ExportedHandler<Env>;
