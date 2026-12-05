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

const stats = (token?: string, query = 'site=recalc&days=7') =>
  call(
    new Request(`https://a.reca.lc/api/stats?${query}`, {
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

  it('validates the stats query', async () => {
    const token = await sign('test-aud');
    expect((await stats(token, 'site=nope&days=7')).status).toBe(400);
    expect((await stats(token, 'site=recalc&days=8')).status).toBe(400);
  });
});
