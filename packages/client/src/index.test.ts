import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createAnalytics, type Payload } from './index';

const vitals = vi.hoisted(() => ({
  lcp: undefined as undefined | ((m: { value: number }) => void),
}));

vi.mock('web-vitals', () => ({
  onLCP: (cb: (m: { value: number }) => void) => {
    vitals.lcp = cb;
  },
  onINP: () => {},
  onCLS: () => {},
  onFCP: () => {},
  onTTFB: () => {},
}));

type Events = {
  'copy-link': { calculator: string; motor?: string };
  ping: undefined;
};

const endpoint = 'https://a.example.com/api/e';
let transport: ReturnType<typeof vi.fn<typeof fetch>>;
let beacon: ReturnType<typeof vi.fn<(url: string, body: string) => boolean>>;
let analytics: ReturnType<typeof createAnalytics<Events>> | undefined;

const sent = (): Payload[] =>
  transport.mock.calls.map(
    ([, init]) => JSON.parse(String(init?.body)) as Payload,
  );

const setVisibility = (state: DocumentVisibilityState) => {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    value: state,
  });
  document.dispatchEvent(new Event('visibilitychange'));
};

const start = (enabled = true) => {
  analytics = createAnalytics<Events>({ site: 'test', endpoint, enabled });
  return analytics;
};

beforeEach(() => {
  transport = vi.fn<typeof fetch>(() => Promise.resolve(new Response()));
  vi.stubGlobal('fetch', transport);
  beacon = vi.fn<(url: string, body: string) => boolean>(() => true);
  Object.defineProperty(navigator, 'sendBeacon', {
    configurable: true,
    value: beacon,
  });
  history.replaceState(null, '', '/start?utm_source=news&secret=1');
  setVisibility('visible');
});

afterEach(() => {
  analytics?.destroy();
  analytics = undefined;
});

describe('transport', () => {
  it('sends every payload with keepalive fetch and never sendBeacon', () => {
    start().track('ping');
    history.pushState(null, '', '/next');
    setVisibility('hidden');
    expect(sent().map((p) => p.kind)).toEqual([
      'pageview',
      'event',
      'engage',
      'pageview',
      'engage',
    ]);
    for (const [url, init] of transport.mock.calls) {
      expect(url).toBe(endpoint);
      expect(init).toEqual({
        method: 'POST',
        body: expect.any(String),
        keepalive: true,
      });
    }
    expect(beacon).not.toHaveBeenCalled();
  });
});

describe('pageviews', () => {
  it('sends the initial pageview without the query string', () => {
    start();
    const [pv] = sent();
    expect(pv).toMatchObject({
      kind: 'pageview',
      site: 'test',
      hostname: 'localhost',
      path: '/start',
      utm: { source: 'news' },
    });
    expect(JSON.stringify(pv)).not.toContain('secret');
    expect(transport.mock.calls[0]?.[0]).toBe(endpoint);
  });

  it('sends a pageview and flushes engagement on SPA navigation', () => {
    start();
    history.pushState(null, '', '/next');
    const kinds = sent().map((p) => p.kind);
    expect(kinds).toEqual(['pageview', 'engage', 'pageview']);
    expect(sent()[2]).toMatchObject({ path: '/next', referrer: '' });
  });

  it('ignores navigation that keeps the same path', () => {
    start();
    history.pushState(null, '', '/start?tab=2');
    expect(sent()).toHaveLength(1);
  });

  it('tracks back/forward navigation', () => {
    start();
    history.pushState(null, '', '/next');
    history.replaceState(null, '', '/back');
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(sent().filter((p) => p.kind === 'pageview')).toHaveLength(3);
  });

  it('sends the title with each pageview and corrects it on engagement', () => {
    document.title = 'Start';
    vi.useFakeTimers();
    start();
    vi.advanceTimersByTime(1000);
    history.pushState(null, '', '/next');
    document.title = 'Next';
    vi.advanceTimersByTime(1000);
    setVisibility('hidden');
    vi.useRealTimers();
    expect(
      sent().map((p) => [p.kind, 'title' in p ? p.title : undefined]),
    ).toEqual([
      ['pageview', 'Start'],
      ['engage', 'Start'],
      ['pageview', 'Start'],
      ['engage', 'Next'],
    ]);
  });
});

describe('engagement', () => {
  it('flushes engaged time and vitals when the page is hidden', () => {
    vi.useFakeTimers();
    start();
    vi.advanceTimersByTime(5000);
    vitals.lcp?.({ value: 1234 });
    setVisibility('hidden');
    vi.useRealTimers();
    const engage = sent().find((p) => p.kind === 'engage');
    expect(engage).toMatchObject({ kind: 'engage', vitals: { lcp: 1234 } });
    expect(
      engage?.kind === 'engage' && engage.engagedMs,
    ).toBeGreaterThanOrEqual(5000);
  });

  it('sends nothing on hide when nothing new happened', () => {
    vi.useFakeTimers();
    start();
    setVisibility('hidden');
    transport.mockClear();
    setVisibility('visible');
    setVisibility('hidden');
    vi.useRealTimers();
    expect(sent()).toEqual([]);
  });
});

describe('custom events', () => {
  it('sends typed events with props and the current path', () => {
    start().track('copy-link', { calculator: 'belt' });
    expect(sent()[1]).toEqual({
      kind: 'event',
      site: 'test',
      name: 'copy-link',
      path: '/start',
      props: { calculator: 'belt' },
    });
  });

  it('tracks outbound link clicks by domain', () => {
    start();
    const link = document.createElement('a');
    link.href = 'https://other.example.org/page?x=1';
    document.body.append(link);
    link.addEventListener('click', (e) => e.preventDefault());
    link.click();
    expect(sent()[1]).toMatchObject({
      kind: 'event',
      name: '$outbound',
      props: { domain: 'other.example.org' },
    });
    link.remove();
  });

  it('type-checks event names and props', () => {
    const a = start(false);
    a.track('ping');
    a.track('copy-link', { calculator: 'x', motor: 'neo' });
    // @ts-expect-error unknown event
    a.track('nope');
    // @ts-expect-error missing props
    a.track('copy-link');
    // @ts-expect-error wrong prop type
    a.track('copy-link', { calculator: 1 });
    expect(sent()).toEqual([]);
  });
});

describe('gating', () => {
  it('does nothing when disabled', () => {
    start(false).track('ping');
    history.pushState(null, '', '/x');
    expect(sent()).toEqual([]);
  });

  it('restores history methods on destroy', () => {
    const original = history.pushState;
    start().destroy();
    expect(history.pushState).toBe(original);
  });
});
