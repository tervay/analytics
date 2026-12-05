import { env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';

import { call, countEvents, pageview, send } from './helpers';

const row = (id: string) =>
  env.DB.prepare('SELECT * FROM events WHERE id = ?')
    .bind(id)
    .first<Record<string, unknown>>();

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
