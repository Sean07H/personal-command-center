-- Encrypted, per-browser background weather alert records.
-- The id is a SHA-256 digest of the push endpoint; payload_enc contains the
-- subscription keys, location, preferences, and alert-deduplication state.
CREATE TABLE IF NOT EXISTS weather_push_subscriptions (
  id TEXT PRIMARY KEY,
  payload_enc TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_weather_push_updated ON weather_push_subscriptions(updated_at);

-- Server-generated VAPID keys are also encrypted with WEATHER_ENCRYPTION_KEY.
CREATE TABLE IF NOT EXISTS weather_vapid_keys (
  id TEXT PRIMARY KEY CHECK (id = 'default'),
  payload_enc TEXT NOT NULL,
  created_at TEXT NOT NULL
);
