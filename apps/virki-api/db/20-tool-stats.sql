CREATE SCHEMA IF NOT EXISTS stats AUTHORIZATION virki_stats;
ALTER SCHEMA stats OWNER TO virki_stats;
REVOKE ALL ON SCHEMA stats FROM PUBLIC;

CREATE TABLE IF NOT EXISTS stats.tool_open_daily (
  tool_id TEXT NOT NULL,
  utc_day DATE NOT NULL,
  opens BIGINT NOT NULL DEFAULT 0 CHECK (opens >= 0),
  PRIMARY KEY (tool_id, utc_day)
);
ALTER TABLE stats.tool_open_daily OWNER TO virki_stats;

SET ROLE virki_stats;
CREATE INDEX IF NOT EXISTS tool_open_daily_utc_day_idx
  ON stats.tool_open_daily (utc_day, tool_id);
RESET ROLE;
