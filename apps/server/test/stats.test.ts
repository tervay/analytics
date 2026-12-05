import { createScheduledController, env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';

import worker from '../src/worker';
import { getStats, rollup } from '../src/worker/stats';

const NOW = Date.parse('2026-12-04T12:00:00Z');
const at = (iso: string) => Date.parse(`2026-12-0${iso}Z`);

type Seed = {
  ts: number;
  visitor: string;
  session: string;
  path: string;
  kind?: 'pageview' | 'event';
  name?: string;
  props?: string;
  country?: string;
  engaged?: number;
};

const seed = (rows: Seed[]) =>
  env.DB.batch(
    rows.map((r) =>
      env.DB.prepare(
        `INSERT INTO events (id, site, ts, kind, name, props, visitor, session, path, country, browser, device, engaged_ms)
        VALUES (?, 'recalc', ?, ?, ?, ?, ?, ?, ?, ?, 'Chrome', 'desktop', ?)`,
      ).bind(
        crypto.randomUUID(),
        r.ts,
        r.kind ?? 'pageview',
        r.name ?? null,
        r.props ?? null,
        r.visitor,
        r.session,
        r.path,
        r.country ?? 'US',
        r.engaged ?? 0,
      ),
    ),
  );

const daily = (dim: string, value: string) =>
  env.DB.prepare(
    `SELECT visitors, pageviews, sessions, bounces, engaged_ms, events
    FROM daily_stats WHERE day = '2026-12-03' AND dim = ? AND value = ?`,
  )
    .bind(dim, value)
    .first();

beforeEach(async () => {
  await seed([
    {
      ts: at('3T10:00:00'),
      visitor: 'a',
      session: 's1',
      path: '/',
      engaged: 1000,
    },
    { ts: at('3T10:05:00'), visitor: 'a', session: 's1', path: '/belt' },
    {
      ts: at('3T10:06:00'),
      visitor: 'a',
      session: 's1',
      path: '/belt',
      kind: 'event',
      name: 'copy-link',
      props: '{"calculator":"belt"}',
    },
    {
      ts: at('3T11:00:00'),
      visitor: 'b',
      session: 's2',
      path: '/belt',
      country: 'DE',
    },
    { ts: at('4T09:00:00'), visitor: 'c', session: 's3', path: '/' },
  ]);
});

describe('rollup', () => {
  it('aggregates finished days and leaves today raw', async () => {
    await rollup(env.DB, 'recalc', NOW);
    expect(await daily('total', '')).toEqual({
      visitors: 2,
      pageviews: 3,
      sessions: 2,
      bounces: 1,
      engaged_ms: 1000,
      events: 1,
    });
    expect(await daily('path', '/belt')).toMatchObject({
      visitors: 2,
      pageviews: 2,
      events: 1,
    });
    expect(await daily('entry', '/')).toMatchObject({ sessions: 1 });
    expect(await daily('exit', '/belt')).toMatchObject({ sessions: 2 });
    expect(await daily('country', 'DE')).toMatchObject({ visitors: 1 });
    expect(await daily('event', 'copy-link')).toMatchObject({ events: 1 });
    expect(await daily('prop', 'copy-link:calculator=belt')).toMatchObject({
      events: 1,
    });
    const today = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM daily_stats WHERE day = '2026-12-04'",
    ).first<number>('n');
    expect(today).toBe(0);
  });

  it('is idempotent', async () => {
    await rollup(env.DB, 'recalc', NOW);
    await rollup(env.DB, 'recalc', NOW);
    expect(await daily('total', '')).toMatchObject({ pageviews: 3 });
  });

  it('runs from the scheduled handler', async () => {
    await worker.scheduled(
      createScheduledController({ scheduledTime: NOW, cron: '15 0 * * *' }),
      env,
    );
    expect(await daily('total', '')).toMatchObject({ visitors: 2 });
  });
});

describe('getStats', () => {
  it('merges rollups with raw rows for today', async () => {
    const before = await getStats(env.DB, 'recalc', 7, NOW);
    await rollup(env.DB, 'recalc', NOW);
    const after = await getStats(env.DB, 'recalc', 7, NOW);
    expect(after).toEqual(before);

    expect(after.current).toEqual({
      visitors: 3,
      pageviews: 4,
      sessions: 3,
      bounces: 2,
      engagedMs: 1000,
      events: 1,
    });
    expect(after.series).toHaveLength(7);
    expect(after.series.slice(-2)).toEqual([
      { day: '2026-12-03', visitors: 2, pageviews: 3 },
      { day: '2026-12-04', visitors: 1, pageviews: 1 },
    ]);
    expect(after.tables.path.map((r) => [r.value, r.visitors])).toEqual([
      ['/', 2],
      ['/belt', 2],
    ]);
    expect(after.tables.event).toMatchObject([
      { value: 'copy-link', events: 1 },
    ]);
    expect(after.tables.prop).toMatchObject([
      { value: 'copy-link:calculator=belt', events: 1 },
    ]);
  });

  it('splits the previous period', async () => {
    const stats = await getStats(env.DB, 'recalc', 1, NOW);
    expect(stats.current.visitors).toBe(1);
    expect(stats.previous.visitors).toBe(2);
  });
});
