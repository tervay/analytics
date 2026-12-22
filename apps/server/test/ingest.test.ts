import { createScheduledController, env } from 'cloudflare:test';
import { afterEach, describe, expect, it, vi } from 'vitest';

import worker from '../src/worker';
import { call, countEvents, pageview, send } from './helpers';

const row = (id: string) =>
  env.DB.prepare('SELECT * FROM events WHERE id = ?')
    .bind(id)
    .first<Record<string, unknown>>();

afterEach(() => {
  vi.useRealTimers();
});

describe('ingest', () => {
  it('stores a pageview with derived context and no raw identifiers', async () => {
    const payload = pageview({ path: '/belt?state=1#x' });
    const res = await send(payload, { ip: '203.0.113.7' });
    expect(res.status).toBe(204);

    const stored = await row(payload.id);
    expect(stored).toMatchObject({
      site: 'recalc',
      kind: 'pageview',
      path: '/belt',
      referrer: 'www.google.com/search',
      referrer_domain: 'google.com',
      utm_source: 'news',
      country: 'US',
      region: 'California',
      city: 'San Jose',
      browser: 'Chrome',
      browser_version: '131',
      os: 'Windows',
      device: 'desktop',
      screen: '1920x1080',
      color_scheme: 'dark',
      touch: 0,
    });
    expect(stored?.visitor).toMatch(/^[0-9a-f]{16}$/);
    const serialized = JSON.stringify(stored);
    for (const leak of ['203.0.113.7', 'Mozilla', 'secret', 'state=1']) {
      expect(serialized).not.toContain(leak);
    }
  });

  it('has no columns for raw identifiers', async () => {
    const { results } = await env.DB.prepare(
      'SELECT name FROM pragma_table_info(?)',
    )
      .bind('events')
      .all<{ name: string }>();
    const columns = results.map((c) => c.name);
    for (const banned of ['ip', 'user_agent', 'ua', 'email', 'latitude']) {
      expect(columns).not.toContain(banned);
    }
  });

  it('groups a visitor into one session and separates other visitors', async () => {
    const a = pageview();
    const b = pageview({ path: '/flywheel' });
    const c = pageview();
    await send(a, { ip: '198.51.100.1' });
    await send(b, { ip: '198.51.100.1' });
    await send(c, { ip: '198.51.100.2' });
    const [ra, rb, rc] = await Promise.all([row(a.id), row(b.id), row(c.id)]);
    expect(rb?.session).toBe(ra?.session);
    expect(rb?.visitor).toBe(ra?.visitor);
    expect(rc?.session).not.toBe(ra?.session);
    expect(rc?.visitor).not.toBe(ra?.visitor);
  });

  it('tracks session entry, exit and pageviews once per pageview', async () => {
    const a = pageview({ utm: { medium: 'Email' } });
    const b = pageview({ path: '/flywheel', referrer: '' });
    await send(a, { ip: '198.51.100.3' });
    await send(b, { ip: '198.51.100.3' });
    await send(a, { ip: '198.51.100.3' });
    const stored = await env.DB.prepare(
      'SELECT s.* FROM sessions s JOIN events e USING (session) WHERE e.id = ?',
    )
      .bind(a.id)
      .first();
    expect(stored).toMatchObject({
      pageviews: 2,
      entry: '/belt',
      exit: '/flywheel',
      entry_referrer: 'google.com',
      entry_medium: 'email',
    });
  });

  it('applies engagement additively', async () => {
    const pv = pageview();
    await send(pv);
    const engage = (engagedMs: number, scroll: number, lcp?: number) =>
      send({
        kind: 'engage',
        site: 'recalc',
        id: pv.id,
        engagedMs,
        scroll,
        ...(lcp !== undefined && { vitals: { lcp } }),
      });
    expect((await engage(1000, 40, 900)).status).toBe(204);
    await engage(500, 20);
    expect(await row(pv.id)).toMatchObject({
      engaged_ms: 1500,
      scroll: 40,
      lcp: 900,
    });
  });

  it('stores the title and lets engagement correct it', async () => {
    const pv = pageview({ title: 'Previous page' });
    await send(pv);
    const engage = (title?: string) =>
      send({
        kind: 'engage',
        site: 'recalc',
        id: pv.id,
        engagedMs: 10,
        scroll: 0,
        title,
      });
    await engage('Belt Calculator');
    await engage();
    expect(await row(pv.id)).toMatchObject({ title: 'Belt Calculator' });
  });

  it('keeps a visitor id for the calendar month only', async () => {
    const visitorAt = async (iso: string) => {
      vi.setSystemTime(new Date(iso));
      const pv = pageview();
      await send(pv, { ip: '198.51.100.50' });
      return (await row(pv.id))?.visitor;
    };
    const first = await visitorAt('2026-12-03T10:00:00Z');
    expect(await visitorAt('2026-12-28T10:00:00Z')).toBe(first);
    expect(await visitorAt('2027-01-02T10:00:00Z')).not.toBe(first);
  });

  it('drops salts from past months', async () => {
    await env.DB.batch([
      env.DB.prepare(
        "INSERT OR REPLACE INTO salts (month, salt) VALUES ('2026-11', 'a')",
      ),
      env.DB.prepare(
        "INSERT OR REPLACE INTO salts (month, salt) VALUES ('2026-12', 'b')",
      ),
    ]);
    await worker.scheduled(
      createScheduledController({
        scheduledTime: Date.parse('2026-12-01T00:15:00Z'),
        cron: '15 0 * * *',
      }),
      env,
    );
    const { results } = await env.DB.prepare(
      "SELECT month FROM salts WHERE month IN ('2026-11', '2026-12')",
    ).all<{ month: string }>();
    expect(results).toEqual([{ month: '2026-12' }]);
  });

  it('stores custom events with props', async () => {
    const res = await send({
      kind: 'event',
      site: 'recalc',
      name: 'copy-link',
      path: '/belt',
      props: { calculator: 'belt', count: 2, ok: true },
    });
    expect(res.status).toBe(204);
    const stored = await env.DB.prepare(
      "SELECT name, props, path FROM events WHERE kind = 'event'",
    ).first();
    expect(stored).toEqual({
      name: 'copy-link',
      path: '/belt',
      props: '{"calculator":"belt","count":2,"ok":true}',
    });
  });

  it.each([
    ['foreign origin', pageview(), { origin: 'https://evil.example' }, 403],
    ['missing origin', pageview(), { origin: '' }, 403],
    ['unknown site', pageview({ site: 'nope' }), {}, 400],
    ['server-only site', pageview({ site: 'recalc-mcp' }), {}, 403],
    ['bad payload', { kind: 'pageview' }, {}, 400],
    ['malformed json', null, { body: '{' }, 400],
    ['oversized body', null, { body: 'x'.repeat(5000) }, 413],
    [
      'too many props',
      {
        kind: 'event',
        site: 'recalc',
        name: 'x',
        path: '/',
        props: Object.fromEntries(
          Array.from({ length: 21 }, (_, i) => [`k${i}`, i]),
        ),
      },
      {},
      400,
    ],
  ])('rejects %s', async (_, payload, options, expected) => {
    expect((await send(payload, options)).status).toBe(expected);
    expect(await countEvents()).toBe(0);
  });

  it('allows CORS only for site origins', async () => {
    const ok = await send(pageview());
    expect(ok.headers.get('Access-Control-Allow-Origin')).toBe(
      'https://reca.lc',
    );
    const foreign = await send(pageview(), { origin: 'https://evil.example' });
    expect(foreign.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('rejects non-POST requests', async () => {
    const res = await call(new Request('https://a.reca.lc/api/e'));
    expect(res.status).toBe(405);
  });

  it('silently drops bots', async () => {
    const res = await send(pageview(), { ua: 'Googlebot/2.1' });
    expect(res.status).toBe(204);
    expect(await countEvents()).toBe(0);
  });

  it('rate limits a single visitor', async () => {
    const statuses = [];
    for (let i = 0; i < 65; i++) {
      statuses.push((await send(pageview(), { ip: '192.0.2.99' })).status);
    }
    expect(statuses).toContain(429);
  });

  it('rate limits an IP that rotates user agents', async () => {
    const statuses = [];
    for (let i = 0; i < 65; i++) {
      const ua = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/${100 + i}.0.0.0 Safari/537.36`;
      statuses.push((await send(pageview(), { ip: '192.0.2.77', ua })).status);
    }
    expect(statuses).toContain(429);
  });
});
