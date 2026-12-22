# analytics

Cookieless, PII-free analytics on Cloudflare Workers + D1, with a type-safe client.

- `packages/client`: `@tervay/analytics`, the browser client (`dist/` is committed)
- `apps/server`: the ingest Worker, the query API, and the dashboard (React + Base UI + TanStack Query)

## Client

```sh
pnpm add github:tervay/analytics#path:/packages/client
```

```ts
import { createAnalytics } from '@tervay/analytics';

type Events = {
  'copy-link': { calculator: string; motor?: string };
  signup: undefined;
};

const analytics = createAnalytics<Events>({
  site: 'recalc',
  endpoint: 'https://a.reca.lc/api/e',
});

analytics.track('copy-link', { calculator: 'Belt' });
analytics.track('signup');
```

Pageviews, page titles, SPA navigation, outbound clicks, engaged time, scroll depth and Web Vitals are tracked automatically.

To add a site, add its id and allowed hostnames to `apps/server/src/shared/sites.ts`.

## Server events

Other Workers on the account can record events without a browser, through a service binding to the `ServerEvents` entrypoint of the `analytics` Worker:

```ts
await env.ANALYTICS.track({
  site: 'recalc-mcp',
  name: 'tool-call',
  path: '/api/mcp',
  props: { tool: 'belt_centers', ok: true },
  ip: request.headers.get('CF-Connecting-IP') ?? '',
  ua: request.headers.get('User-Agent') ?? '',
  geo: { country: request.cf?.country },
});
```

The site must be listed in `SERVER_SITES` (with no hostnames in `SITES`, so browsers cannot write to it). The IP and User-Agent are hashed into the visitor id exactly as for browser events and never stored. There is no bot filter or rate limit on this path; the calling Worker owns both.

## Privacy model

- No cookies or device storage. No IP, full user agent, or persistent identifier is ever stored.
- Unique visitors: `sha256(monthly_salt, site, ip, ua)` truncated to 64 bits. The salt is random, lives for one UTC calendar month, and is deleted by the daily cron once the month ends. A returning visitor is recognized within a month and never across months.
- Paths are stored without query strings. Referrers are stored as host + path only.
- Bots are dropped. Each visitor is rate limited to 60 requests/min.

## Dashboard

- Overview: visitors, visits, views, bounce rate, engaged time and views per visit, each compared with the previous period; a traffic chart by hour, day or month; breakdowns by page, entry/exit page, title, referrer, channel, UTM, country/region/city (with a world map), browser, OS, device, language, screen, hostname, events, outbound links and event properties.
- Click any row, or use "Add filter", to filter everything by `is`, `is not`, `contains` or `excludes`. Event and property filters select whole sessions.
- Date presets, custom ranges, and period stepping. Chart buckets use the viewer's current UTC offset.
- Realtime: active visitors, views per minute, and a live activity feed for the last 30 minutes.
- All state lives in the URL, so every view is linkable.

Queries run directly against raw `events`; there are no rollups.

## Development

```sh
pnpm install
pnpm -F server db:migrate
pnpm -F server seed
pnpm -F server dev
pnpm check
```

In `vite dev` mode, auth is bypassed. Production builds compile that check out.

## Deploy

1. `pnpm -F server exec wrangler login`
2. `pnpm -F server exec wrangler d1 create analytics`, then copy the id into `database_id` in `apps/server/wrangler.jsonc`.
3. `pnpm -F server exec wrangler d1 migrations apply analytics --remote`
4. Zero Trust → Access → Applications → add a self-hosted app for `a.reca.lc` with an Allow policy for your email. Then add a second app for `a.reca.lc/api/e` with a **Bypass** policy for Everyone.
5. Copy the team domain (`<team>.cloudflareaccess.com`) and the first app's Application Audience (AUD) tag into `vars` in `wrangler.jsonc`.
6. `pnpm -F server run deploy`. This also attaches the `a.reca.lc` custom domain.

After that, every push to `main` runs `pnpm check`, applies D1 migrations and deploys (`.github/workflows/deploy.yml`). It needs a `CLOUDFLARE_API_TOKEN` repository secret (the "Edit Cloudflare Workers" template plus Account → D1 → Edit) and a `CLOUDFLARE_ACCOUNT_ID` repository variable.
