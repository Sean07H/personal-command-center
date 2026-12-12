-- Encrypted Canvas iCalendar feed configuration plus a read-only cache of events.
-- Apply once to the existing RESEARCH_DB D1 database; safe to rerun.
CREATE TABLE IF NOT EXISTS canvas_calendar_config (
  id TEXT PRIMARY KEY CHECK (id = 'default'),
  feed_url_enc TEXT NOT NULL,
  last_sync_at TEXT,
  last_error TEXT,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS canvas_calendar_events (
  uid TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  start_at TEXT NOT NULL,
  start_tzid TEXT NOT NULL DEFAULT '',
  end_at TEXT NOT NULL DEFAULT '',
  end_tzid TEXT NOT NULL DEFAULT '',
  all_day INTEGER NOT NULL DEFAULT 0 CHECK (all_day IN (0,1)),
  description TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  event_url TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_canvas_calendar_events_start ON canvas_calendar_events(start_at);
