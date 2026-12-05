import { env } from 'cloudflare:test';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { call } from './helpers';

const ISSUER = 'https://team.cloudflareaccess.com';
let sign: (audience: string) => Promise<string>;

beforeAll(async () => {
  const { publicKey, privateKey } = await generateKeyPair('RS256', {
    extractable: true,
  });
  const jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256' };
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
    Response.json({ keys: [jwk] }),
  );
  sign = (audience) =>
    new SignJWT({})
      .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
      .setIssuer(ISSUER)
      .setAudience(audience)
      .setExpirationTime('1h')
      .sign(privateKey);
});

const DAY = 86_400_000;
const RANGE = `site=recalc&from=${DAY}&to=${8 * DAY}`;

const stats = (token?: string, path = `summary?${RANGE}`) =>
  call(
    new Request(`https://a.reca.lc/api/${path}`, {
      headers: token ? { 'Cf-Access-Jwt-Assertion': token } : {},
    }),
  );

describe('dashboard auth', () => {
  it('rejects requests without an Access token', async () => {
    expect((await stats()).status).toBe(401);
  });

  it('rejects tokens for another application', async () => {
    expect((await stats(await sign('other-aud'))).status).toBe(401);
  });

  it('serves stats for a valid Access token', async () => {
    const res = await stats(await sign('test-aud'));
    expect(res.status).toBe(200);
    expect(await res.json()).toHaveProperty('current.visitors', 0);
  });

  it('caches stats responses', async () => {
    const token = await sign('test-aud');
    const path = `summary?site=recalc&from=${DAY}&to=${2 * DAY}`;
    const first = await stats(token, path);
    expect(first.headers.get('Cache-Control')).toBe('max-age=86400');
    await env.DB.prepare(
      `INSERT INTO events (id, site, ts, kind, visitor, session, path)
      VALUES ('cached', 'recalc', ?, 'pageview', 'v', 's', '/')`,
    )
      .bind(DAY + 1)
      .run();
    expect(await (await stats(token, path)).json()).toHaveProperty(
      'current.visitors',
      0,
    );
  });

  it.each([
    ['summary?site=nope&from=0&to=1', 400],
    [`summary?site=recalc&from=${DAY}&to=${DAY}`, 400],
    [`summary?site=recalc&from=0&to=${401 * DAY}`, 400],
    [`summary?${RANGE}&filters=${encodeURIComponent('{')}`, 400],
    [
      `summary?${RANGE}&filters=${encodeURIComponent('[{"dim":"ip","op":"eq","value":"x"}]')}`,
      400,
    ],
    [
      `summary?${RANGE}&filters=${encodeURIComponent('[{"dim":"country","op":"eq","value":"US"}]')}`,
      200,
    ],
    [`series?${RANGE}&unit=day&tz=60`, 200],
    [`series?site=recalc&from=0&to=${60 * DAY}&unit=hour`, 400],
    [`metrics?${RANGE}&dim=path&limit=501`, 400],
    [`metrics?${RANGE}&dim=prop&search=x`, 200],
    ['realtime?site=recalc', 200],
    ['nope', 404],
  ])('answers %s with %i', async (path, status) => {
    expect((await stats(await sign('test-aud'), path)).status).toBe(status);
  });
});
