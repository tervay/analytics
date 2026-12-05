DROP TABLE daily_stats;

DROP TABLE salts;

CREATE TABLE salts (
  month TEXT PRIMARY KEY,
  salt TEXT NOT NULL
);

ALTER TABLE events ADD COLUMN title TEXT;
