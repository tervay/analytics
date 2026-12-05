# analytics

Cookieless, PII-free analytics on Cloudflare Workers + D1, with a type-safe client.

- `packages/client`: `@tervay/analytics`, the browser client (`dist/` is committed)
- `apps/server`: the ingest Worker, the daily rollup cron, and the dashboard (React + shadcn)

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

Pageviews, SPA navigation, outbound clicks, engaged time, scroll depth and Web Vitals are tracked automatically.

To add a site, add its id and allowed hostnames to `apps/server/src/shared/sites.ts`.

## Privacy model

- No cookies or device storage. No IP, full user agent, or persistent identifier is ever stored.
- Unique visitors: `sha256(daily_salt, site, ip, ua)` truncated to 64 bits. The salt is random, lives for one UTC day, and is then deleted.
- Paths are stored without query strings. Referrers are stored as host + path only.
- Bots are dropped. Each visitor is rate limited to 60 requests/min.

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
