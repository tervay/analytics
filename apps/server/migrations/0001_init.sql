CREATE TABLE events (
  id TEXT PRIMARY KEY,
  site TEXT NOT NULL,
  ts INTEGER NOT NULL,
  kind TEXT NOT NULL,
  name TEXT,
  props TEXT,
  visitor TEXT NOT NULL,
  session TEXT NOT NULL,
  hostname TEXT,
  path TEXT NOT NULL,
  referrer TEXT,
  referrer_domain TEXT,
  utm_source TEXT,
  utm_medium TEXT,
  utm_campaign TEXT,
  utm_term TEXT,
  utm_content TEXT,
  country TEXT,
  region TEXT,
  city TEXT,
  continent TEXT,
  timezone TEXT,
  browser TEXT,
  browser_version TEXT,
  os TEXT,
  os_version TEXT,
  device TEXT,
  screen TEXT,
  viewport INTEGER,
  language TEXT,
  color_scheme TEXT,
  connection TEXT,
  touch INTEGER,
  engaged_ms INTEGER NOT NULL DEFAULT 0,
  scroll INTEGER NOT NULL DEFAULT 0,
  lcp REAL,
  inp REAL,
  cls REAL,
  fcp REAL,
  ttfb REAL
);

CREATE INDEX events_site_ts ON events (site, ts);
CREATE INDEX events_visitor_ts ON events (visitor, ts);

CREATE TABLE daily_stats (
  site TEXT NOT NULL,
  day TEXT NOT NULL,
  dim TEXT NOT NULL,
  value TEXT NOT NULL,
  visitors INTEGER NOT NULL,
  pageviews INTEGER NOT NULL,
  sessions INTEGER NOT NULL,
  bounces INTEGER NOT NULL,
  engaged_ms INTEGER NOT NULL,
  events INTEGER NOT NULL,
  PRIMARY KEY (site, day, dim, value)
) WITHOUT ROWID;

CREATE TABLE salts (
  day TEXT PRIMARY KEY,
  salt TEXT NOT NULL
);
