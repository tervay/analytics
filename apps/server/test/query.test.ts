import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';

import type { Filter, Scope } from '../src/shared/types';
import { recordSession } from '../src/worker/ingest';
import {
  buckets,
  metrics,
  realtime,
  series,
  summary,
  vitals,
} from '../src/worker/query';

const at = (iso: string) => Date.parse(`2026-${iso}Z`);
const NOW = at('12-04T12:00:00');

type Seed = {
  ts: string;
  visitor: string;
  session: string;
  path: string;
  kind?: 'pageview' | 'event';
  name?: string;
  props?: string;
  referrer?: string;
  country?: string | null;
  engaged?: number;
};

const seed = (rows: Seed[]) =>
  env.DB.batch(
    rows.flatMap((r) => [
      env.DB.prepare(
        `INSERT INTO events (id, site, ts, kind, name, props, visitor, session, path, referrer_domain, country, browser, engaged_ms)
        VALUES (?, 'recalc', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Chrome', ?)`,
      ).bind(
        crypto.randomUUID(),
        at(r.ts),
        r.kind ?? 'pageview',
        r.name ?? null,
        r.props ?? null,
        r.visitor,
        r.session,
        r.path,
        r.referrer ?? null,
        r.country === undefined ? 'US' : r.country,
        r.engaged ?? 0,
      ),
      ...(r.kind === 'event'
        ? []
        : [
            recordSession(env.DB, {
              session: r.session,
              path: r.path,
              referrer_domain: r.referrer ?? null,
            }),
          ]),
    ]),
  );

const scope = (filters: Filter[] = []): Scope => ({
  site: 'recalc',
  from: at('12-01T00:00:00'),
  to: NOW,
  filters,
});

beforeEach(async () => {
  await seed([
    { ts: '11-29T10:00:00', visitor: 'd', session: 's0', path: '/' },
    {
      ts: '12-03T10:00:00',
      visitor: 'a',
      session: 's1',
      path: '/',
      referrer: 'google.com',
      engaged: 1000,
    },
    { ts: '12-03T10:05:00', visitor: 'a', session: 's1', path: '/belt' },
    {
      ts: '12-03T10:06:00',
      visitor: 'a',
      session: 's1',
      path: '/belt',
      kind: 'event',
      name: 'copy-link',
      props: '{"calculator":"belt"}',
    },
    {
      ts: '12-03T11:00:00',
      visitor: 'b',
      session: 's2',
      path: '/belt',
      referrer: 'reddit.com',
      country: 'DE',
    },
    { ts: '12-04T08:00:00', visitor: 'a', session: 's4', path: '/flywheel' },
    {
      ts: '12-04T09:00:00',
      visitor: 'c',
      session: 's3',
      path: '/',
      country: null,
    },
  ]);
});

describe('summary', () => {
  it('counts a returning visitor once across days', async () => {
    expect(await summary(env.DB, scope())).toEqual({
      current: {
        visitors: 3,
        pageviews: 5,
        sessions: 4,
        bounces: 3,
        engagedMs: 1000,
        events: 1,
      },
      previous: {
        visitors: 1,
        pageviews: 1,
        sessions: 1,
        bounces: 1,
        engagedMs: 0,
        events: 0,
      },
    });
  });

  it.each<[string, Filter[], number, number]>([
    ['eq', [{ dim: 'country', op: 'eq', value: 'DE' }], 1, 1],
    ['neq keeps unknowns', [{ dim: 'country', op: 'neq', value: 'DE' }], 2, 4],
    ['contains', [{ dim: 'path', op: 'c', value: 'EL' }], 2, 3],
    ['does not contain', [{ dim: 'path', op: 'nc', value: 'el' }], 2, 2],
    ['escapes wildcards', [{ dim: 'path', op: 'c', value: '%' }], 0, 0],
    [
      'combined',
      [
        { dim: 'country', op: 'eq', value: 'DE' },
        { dim: 'path', op: 'eq', value: '/belt' },
      ],
      1,
      1,
    ],
    ['entry page', [{ dim: 'entry', op: 'eq', value: '/' }], 2, 3],
    ['channel', [{ dim: 'channel', op: 'eq', value: 'Direct' }], 2, 2],
    [
      'event by session',
      [{ dim: 'event', op: 'eq', value: 'copy-link' }],
      1,
      2,
    ],
    ['without event', [{ dim: 'event', op: 'neq', value: 'copy-link' }], 3, 3],
    [
      'event property',
      [{ dim: 'prop', op: 'eq', value: 'copy-link · calculator = belt' }],
      1,
      2,
    ],
  ])('filters by %s', async (_, filters, visitors, pageviews) => {
    const { current } = await summary(env.DB, scope(filters));
    expect([current.visitors, current.pageviews]).toEqual([
      visitors,
      pageviews,
    ]);
  });
});

describe('metrics', () => {
  const values = async (dim: Parameters<typeof metrics>[2], search?: string) =>
    (await metrics(env.DB, scope(), dim, 10, search)).map((r) => [
      r.value,
      r.visitors,
    ]);

  it.each<[Parameters<typeof metrics>[2], [string, number][]]>([
    [
      'path',
      [
        ['/', 2],
        ['/belt', 2],
        ['/flywheel', 1],
      ],
    ],
    [
      'entry',
      [
        ['/', 2],
        ['/belt', 1],
        ['/flywheel', 1],
      ],
    ],
    [
      'exit',
      [
        ['/belt', 2],
        ['/', 1],
        ['/flywheel', 1],
      ],
    ],
    [
      'channel',
      [
        ['Direct', 2],
        ['Organic search', 1],
        ['Social', 1],
      ],
    ],
    [
      'country',
      [
        ['US', 1],
        ['DE', 1],
      ],
    ],
    ['event', [['copy-link', 1]]],
    ['prop', [['copy-link · calculator = belt', 1]]],
  ])('groups by %s', async (dim, expected) => {
    expect(await values(dim)).toEqual(expected);
  });

  it('buckets viewports and labels touch', async () => {
    await env.DB.exec(
      "UPDATE events SET viewport = IIF(visitor = 'b', 400, 1200), touch = visitor = 'b' WHERE kind = 'pageview'",
    );
    expect(await values('viewport')).toEqual([
      ['1024–1439px', 2],
      ['< 640px', 1],
    ]);
    expect(await values('touch')).toEqual([
      ['No touch', 2],
      ['Touch', 1],
    ]);
  });

  it('searches and limits', async () => {
    expect(await values('path', 'FLY')).toEqual([['/flywheel', 1]]);
    expect(await metrics(env.DB, scope(), 'path', 1)).toHaveLength(1);
  });

  it('applies filters', async () => {
    const rows = await metrics(
      env.DB,
      scope([{ dim: 'country', op: 'eq', value: 'DE' }]),
      'path',
      10,
    );
    expect(rows.map((r) => r.value)).toEqual(['/belt']);
  });

  it('applies session filters', async () => {
    const rows = await metrics(
      env.DB,
      scope([{ dim: 'entry', op: 'eq', value: '/belt' }]),
      'path',
      10,
    );
    expect(rows.map((r) => r.value)).toEqual(['/belt']);
  });
});

describe('vitals', () => {
  beforeEach(async () => {
    await env.DB.exec(
      "UPDATE events SET lcp = CASE WHEN visitor = 'a' AND path = '/' THEN 1000 WHEN visitor = 'a' AND path = '/belt' THEN 3000 WHEN visitor = 'b' THEN 5000 WHEN path = '/flywheel' THEN 2000 END, inp = IIF(visitor = 'b', 100, NULL) WHERE kind = 'pageview'",
    );
  });

  it('reports p75 and ratings across the scope', async () => {
    expect(await vitals(env.DB, scope(), 10)).toEqual([
      {
        value: '',
        samples: 4,
        lcp: { n: 4, p75: 3000, good: 2, poor: 1 },
        inp: { n: 1, p75: 100, good: 1, poor: 0 },
      },
    ]);
  });

  it('groups by dimension and applies filters', async () => {
    const byPath = await vitals(env.DB, scope(), 10, 'path');
    expect(byPath.map((r) => [r.value, r.samples, r.lcp?.p75])).toEqual([
      ['/belt', 2, 5000],
      ['/', 1, 1000],
      ['/flywheel', 1, 2000],
    ]);
    const filtered = await vitals(
      env.DB,
      scope([{ dim: 'country', op: 'eq', value: 'DE' }]),
      10,
    );
    expect(filtered[0]?.lcp?.p75).toBe(5000);
  });
});

describe('series', () => {
  it('zero-fills days and aligns the previous period', async () => {
    const { current, previous } = await series(env.DB, scope(), 0, 'day');
    expect(current.map((p) => [p.t, p.visitors, p.pageviews])).toEqual([
      ['2026-12-01', 0, 0],
      ['2026-12-02', 0, 0],
      ['2026-12-03', 2, 3],
      ['2026-12-04', 2, 2],
    ]);
    expect(previous.map((p) => [p.t, p.pageviews])).toEqual([
      ['2026-11-27', 0],
      ['2026-11-28', 0],
      ['2026-11-29', 1],
      ['2026-11-30', 0],
    ]);
  });

  it('buckets in the viewer timezone', async () => {
    const { current } = await series(env.DB, scope(), -600, 'day');
    expect(current.map((p) => [p.t, p.pageviews])).toEqual([
      ['2026-11-30', 0],
      ['2026-12-01', 0],
      ['2026-12-02', 0],
      ['2026-12-03', 5],
      ['2026-12-04', 0],
    ]);
  });

  it('formats hour and month buckets', () => {
    const from = at('12-03T10:30:00');
    expect(buckets(from, from + 2 * 3_600_000, 0, 'hour')).toEqual([
      '2026-12-03 10:00',
      '2026-12-03 11:00',
      '2026-12-03 12:00',
    ]);
    expect(buckets(at('11-15T00:00:00'), NOW, 0, 'month')).toEqual([
      '2026-11',
      '2026-12',
    ]);
  });
});

describe('realtime', () => {
  it('reports active visitors, minutes and recent activity', async () => {
    const live = await realtime(env.DB, 'recalc', at('12-04T09:03:30'));
    expect(live.active).toBe(1);
    expect(live.minutes).toHaveLength(30);
    expect(live.minutes[26]).toEqual({ pageviews: 1, visitors: 1 });
    expect(live.recent).toMatchObject([{ path: '/', kind: 'pageview' }]);
  });
});
