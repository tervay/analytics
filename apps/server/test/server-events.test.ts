import { createExecutionContext, env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { ZodError } from 'zod';

import { ServerEvents } from '../src/worker';
import { countEvents } from './helpers';

const events = () => new ServerEvents(createExecutionContext(), env);

const toolCall = (overrides: Record<string, unknown> = {}) => ({
  site: 'recalc-mcp',
  name: 'tool-call',
  path: '/api/mcp',
  props: { tool: 'belt_centers', client: 'claude-code', ok: true, ms: 4 },
  ip: '203.0.113.7',
  ua: 'claude-code/2.1.0',
  geo: { country: 'US', region: 'California', city: 'San Jose' },
  ...overrides,
});

const stored = () =>
  env.DB.prepare('SELECT * FROM events').first<Record<string, unknown>>();

describe('ServerEvents.track', () => {
  it('stores a server event without raw identifiers', async () => {
    await events().track(toolCall());

    const row = await stored();
    expect(row).toMatchObject({
      site: 'recalc-mcp',
      kind: 'event',
      name: 'tool-call',
      path: '/api/mcp',
      country: 'US',
      region: 'California',
      city: 'San Jose',
    });
    expect(JSON.parse(String(row?.props))).toEqual({
      tool: 'belt_centers',
      client: 'claude-code',
      ok: true,
      ms: 4,
    });
    expect(row?.visitor).toMatch(/^[0-9a-f]{16}$/);
    expect(JSON.stringify(row)).not.toContain('203.0.113.7');
    expect(JSON.stringify(row)).not.toContain('claude-code/2.1.0');
  });

  it('keeps one visitor in one session across calls', async () => {
    await events().track(toolCall());
    await events().track(toolCall());

    const { results } = await env.DB.prepare(
      'SELECT DISTINCT visitor, session FROM events',
    ).all();
    expect(results).toHaveLength(1);
  });

  it('strips the query string from the path', async () => {
    await events().track(toolCall({ path: '/api/mcp?key=secret' }));
    expect((await stored())?.path).toBe('/api/mcp');
  });

  it('rejects a site that is not a server site', async () => {
    await expect(events().track(toolCall({ site: 'recalc' }))).rejects.toThrow(
      ZodError,
    );
    await expect(events().track(toolCall({ site: 'nope' }))).rejects.toThrow(
      ZodError,
    );
    expect(await countEvents()).toBe(0);
  });

  it('rejects malformed events', async () => {
    await expect(
      events().track(toolCall({ props: { tool: 'x'.repeat(201) } })),
    ).rejects.toThrow(ZodError);
    expect(await countEvents()).toBe(0);
  });
});
