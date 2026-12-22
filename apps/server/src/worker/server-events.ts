import { WorkerEntrypoint } from 'cloudflare:workers';
import { z } from 'zod';

import { SERVER_SITES } from '../shared/sites';
import { insert, stripQuery } from './ingest';
import { parseUserAgent } from './ua';
import { monthlySalt, sessionFor, utcMonth, visitorHash } from './visitor';

const text = (max: number) => z.string().max(max);

const serverEventSchema = z.object({
  site: z.string().refine((id) => SERVER_SITES.has(id)),
  name: text(100),
  path: text(1000),
  props: z
    .record(text(40), z.union([text(200), z.number(), z.boolean()]))
    .refine((props) => Object.keys(props).length <= 20)
    .optional(),
  // The caller's view of its own client. Hashed into the visitor id and then
  // dropped, as browser ingest does.
  ip: text(64),
  ua: text(1000),
  geo: z
    .object({
      country: text(8).optional(),
      region: text(200).optional(),
      city: text(200).optional(),
      continent: text(8).optional(),
      timezone: text(100).optional(),
    })
    .optional(),
});

export type ServerEvent = z.input<typeof serverEventSchema>;

/**
 * RPC entrypoint for events recorded by other Workers, reached only through a
 * service binding. Callers have no browser Origin and may use agent User-Agents
 * that isbot would drop, so this skips the public ingest checks; the caller is
 * responsible for its own rate limiting.
 */
export class ServerEvents extends WorkerEntrypoint<Env> {
  async track(input: ServerEvent): Promise<void> {
    const event = serverEventSchema.parse(input);
    const db = this.env.DB;
    const now = Date.now();
    const salt = await monthlySalt(db, utcMonth(now));
    const visitor = await visitorHash(salt, event.site, event.ip, event.ua);
    await insert(db, {
      id: crypto.randomUUID(),
      site: event.site,
      ts: now,
      kind: 'event',
      name: event.name,
      props: event.props ? JSON.stringify(event.props) : null,
      visitor,
      session: await sessionFor(db, visitor, now),
      path: stripQuery(event.path),
      ...event.geo,
      ...parseUserAgent(event.ua),
    });
  }
}
