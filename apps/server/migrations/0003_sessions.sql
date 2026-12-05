CREATE TABLE sessions (
  session TEXT PRIMARY KEY,
  pageviews INTEGER NOT NULL,
  entry TEXT NOT NULL,
  exit TEXT NOT NULL,
  entry_referrer TEXT,
  entry_medium TEXT
) WITHOUT ROWID;

INSERT INTO sessions
SELECT session,
  COUNT(*),
  MAX(CASE WHEN rf = 1 THEN path END),
  MAX(CASE WHEN rl = 1 THEN path END),
  MAX(CASE WHEN rf = 1 THEN referrer_domain END),
  MAX(CASE WHEN rf = 1 THEN LOWER(utm_medium) END)
FROM (
  SELECT session, path, referrer_domain, utm_medium,
    ROW_NUMBER() OVER (PARTITION BY session ORDER BY ts) AS rf,
    ROW_NUMBER() OVER (PARTITION BY session ORDER BY ts DESC) AS rl
  FROM events WHERE kind = 'pageview'
)
GROUP BY session;
