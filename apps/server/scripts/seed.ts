import { randomUUID } from 'node:crypto';

const DAY_MS = 86_400_000;
const pick = <T>(items: readonly T[]): T =>
  items[Math.floor(Math.random() * items.length)] as T;
const sql = (value: string | number | null) =>
  value === null
    ? 'NULL'
    : typeof value === 'number'
      ? String(value)
      : `'${value.replaceAll("'", "''")}'`;

const paths = [
  '/',
  '/belt',
  '/flywheel',
  '/arm',
  '/linear',
  '/ratio',
  '/motors',
];
const referrers = [
  null,
  null,
  'google.com',
  'chiefdelphi.com',
  'reddit.com',
  'discord.com',
];
const countries = ['US', 'US', 'US', 'CA', 'GB', 'AU', 'IL', 'TR', 'BR', 'IN'];
const browsers = ['Chrome', 'Chrome', 'Safari', 'Firefox', 'Microsoft Edge'];
const devices = ['desktop', 'desktop', 'mobile', 'tablet'];

const rows: string[] = [];
const today = Math.floor(Date.now() / DAY_MS) * DAY_MS;

for (let d = 120; d >= 0; d--) {
  const visitors = 20 + Math.floor(Math.random() * 60);
  for (let v = 0; v < visitors; v++) {
    const visitor = randomUUID().slice(0, 16);
    const session = randomUUID();
    const country = pick(countries);
    const browser = pick(browsers);
    const device = pick(devices);
    let ts =
      today - d * DAY_MS + Math.floor(Math.random() * (DAY_MS - 3_600_000));
    if (ts > Date.now()) continue;
    const views = 1 + Math.floor(Math.random() * 4);
    for (let p = 0; p < views; p++) {
      const path = pick(paths);
      rows.push(
        [
          randomUUID(),
          'recalc',
          ts,
          'pageview',
          null,
          null,
          visitor,
          session,
          path,
          p === 0 ? pick(referrers) : null,
          country,
          browser,
          device,
          Math.floor(Math.random() * 120_000),
        ]
          .map(sql)
          .join(', '),
      );
      if (Math.random() < 0.3) {
        rows.push(
          [
            randomUUID(),
            'recalc',
            ts + 1000,
            'event',
            'copy-link',
            JSON.stringify({ calculator: path.slice(1) || 'home' }),
            visitor,
            session,
            path,
            null,
            country,
            browser,
            device,
            0,
          ]
            .map(sql)
            .join(', '),
        );
      }
      ts += 30_000 + Math.floor(Math.random() * 120_000);
    }
  }
}

for (let i = 0; i < rows.length; i += 200) {
  console.log(
    `INSERT INTO events (id, site, ts, kind, name, props, visitor, session, path, referrer_domain, country, browser, device, engaged_ms) VALUES\n(${rows.slice(i, i + 200).join('),\n(')});`,
  );
}
