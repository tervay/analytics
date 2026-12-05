import { z } from 'zod';

import { SITES } from '../shared/sites';
import { RANGES } from '../shared/types';
import { authorized } from './auth';
import { ingest } from './ingest';
import { getStats, rollup } from './stats';

const statsQuery = z.object({
  site: z.string().refine((site) => SITES.has(site)),
  days: z.coerce.number().pipe(z.literal(RANGES)),
});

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
    if (url.pathname === '/api/stats') {
      const query = statsQuery.safeParse(Object.fromEntries(url.searchParams));
      if (!query.success) return new Response(null, { status: 400 });
      return Response.json(
        await getStats(env.DB, query.data.site, query.data.days, Date.now()),
      );
    }
    return new Response(null, { status: 404 });
  },

  async scheduled(controller, env) {
    for (const site of SITES.keys()) {
      await rollup(env.DB, site, controller.scheduledTime);
    }
  },
} satisfies ExportedHandler<Env>;
