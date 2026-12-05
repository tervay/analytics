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

const pages: [string, string][] = [
  ['/', 'ReCalc · FRC Mechanism Calculators'],
  ['/belt', 'Belt Calculator · ReCalc'],
  ['/flywheel', 'Flywheel Calculator · ReCalc'],
  ['/arm', 'Arm Calculator · ReCalc'],
  ['/linear', 'Linear Mechanism · ReCalc'],
  ['/ratio', 'Gear Ratio · ReCalc'],
  ['/motors', 'Motor Comparison · ReCalc'],
];
const referrers = [
  null,
  null,
  'google.com',
  'google.com',
  'chiefdelphi.com',
  'reddit.com',
  'discord.com',
  'bing.com',
  'youtube.com',
];
const campaigns = [
  null,
  null,
  null,
  null,
  ['chiefdelphi', 'forum', 'kickoff-2027'],
  ['newsletter', 'email', 'dec-update'],
] as const;
const places: [string, string, string][] = [
  ['US', 'California', 'San Jose'],
  ['US', 'Michigan', 'Detroit'],
  ['US', 'Texas', 'Houston'],
  ['US', 'Minnesota', 'Minneapolis'],
  ['CA', 'Ontario', 'Toronto'],
  ['GB', 'England', 'London'],
  ['AU', 'New South Wales', 'Sydney'],
  ['IL', 'Tel Aviv', 'Tel Aviv'],
  ['TR', 'Istanbul', 'Istanbul'],
  ['BR', 'São Paulo', 'São Paulo'],
  ['IN', 'Karnataka', 'Bengaluru'],
];
const clients: [string, string, string, string][] = [
  ['Chrome', 'Windows', 'desktop', '1920x1080'],
  ['Chrome', 'Windows', 'desktop', '2560x1440'],
  ['Safari', 'macOS', 'desktop', '1440x900'],
  ['Safari', 'iOS', 'mobile', '390x844'],
  ['Firefox', 'Linux', 'desktop', '1920x1080'],
  ['Microsoft Edge', 'Windows', 'desktop', '1536x864'],
  ['Chrome', 'Android', 'mobile', '412x915'],
  ['Chrome', 'Chrome OS', 'desktop', '1366x768'],
];
const languages = [
  'en-US',
  'en-US',
  'en-US',
  'en-GB',
  'he-IL',
  'tr-TR',
  'pt-BR',
];
const outbound = [
  'github.com',
  'revrobotics.com',
  'wcproducts.com',
  'andymark.com',
];

const columns = [
  'id',
  'site',
  'ts',
  'kind',
  'name',
  'props',
  'visitor',
  'session',
  'hostname',
  'path',
  'title',
  'referrer_domain',
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'country',
  'region',
  'city',
  'browser',
  'os',
  'device',
  'screen',
  'language',
  'engaged_ms',
];
const rows: string[] = [];
const sessions: string[] = [];
const now = Date.now();
const visitors = Array.from({ length: 900 }, () => ({
  id: randomUUID().slice(0, 16),
  place: pick(places),
  client: pick(clients),
  language: pick(languages),
}));

const visit = (start: number) => {
  const visitor = pick(visitors);
  const session = randomUUID();
  const referrer = pick(referrers);
  const campaign = referrer ? null : pick(campaigns);
  let ts = start;
  const views = 1 + Math.floor(Math.random() * 4);
  const paths: string[] = [];
  for (let p = 0; p < views && ts <= now; p++) {
    const [path, title] = pick(pages);
    paths.push(path);
    const base = {
      site: 'recalc',
      visitor: visitor.id,
      session,
      hostname: 'reca.lc',
      path,
      country: visitor.place[0],
      region: visitor.place[1],
      city: visitor.place[2],
      browser: visitor.client[0],
      os: visitor.client[1],
      device: visitor.client[2],
      engaged_ms: 0,
    };
    rows.push(
      row({
        ...base,
        id: randomUUID(),
        ts,
        kind: 'pageview',
        title,
        referrer_domain: p === 0 ? referrer : null,
        utm_source: p === 0 ? (campaign?.[0] ?? null) : null,
        utm_medium: p === 0 ? (campaign?.[1] ?? null) : null,
        utm_campaign: p === 0 ? (campaign?.[2] ?? null) : null,
        screen: visitor.client[3],
        language: visitor.language,
        engaged_ms: Math.floor(Math.random() * 180_000),
      }),
    );
    if (Math.random() < 0.3) {
      rows.push(
        row({
          ...base,
          id: randomUUID(),
          ts: ts + 1000,
          kind: 'event',
          name: 'copy-link',
          props: JSON.stringify({ calculator: path.slice(1) || 'home' }),
        }),
      );
    }
    if (Math.random() < 0.12) {
      rows.push(
        row({
          ...base,
          id: randomUUID(),
          ts: ts + 2000,
          kind: 'event',
          name: '$outbound',
          props: JSON.stringify({ domain: pick(outbound) }),
        }),
      );
    }
    ts += 30_000 + Math.floor(Math.random() * 120_000);
  }
  if (paths.length) {
    sessions.push(
      [
        session,
        paths.length,
        paths[0]!,
        paths.at(-1)!,
        referrer,
        campaign?.[1] ?? null,
      ]
        .map(sql)
        .join(', '),
    );
  }
};

const row = (values: Record<string, string | number | null>) =>
  columns.map((c) => sql(values[c] ?? null)).join(', ');

const today = Math.floor(now / DAY_MS) * DAY_MS;
for (let d = 120; d >= 0; d--) {
  const weekend = [0, 6].includes(new Date(today - d * DAY_MS).getUTCDay());
  const count = (weekend ? 30 : 55) + Math.floor(Math.random() * 40);
  for (let v = 0; v < count; v++) {
    visit(today - d * DAY_MS + Math.floor(Math.random() * DAY_MS));
  }
}
for (let v = 0; v < 40; v++)
  visit(now - Math.floor(Math.random() * 30 * 60_000));

for (let i = 0; i < rows.length; i += 200) {
  console.log(
    `INSERT INTO events (${columns.join(', ')}) VALUES\n(${rows.slice(i, i + 200).join('),\n(')});`,
  );
}
for (let i = 0; i < sessions.length; i += 200) {
  console.log(
    `INSERT INTO sessions VALUES\n(${sessions.slice(i, i + 200).join('),\n(')});`,
  );
}
