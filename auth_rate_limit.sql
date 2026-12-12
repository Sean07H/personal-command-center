-- Failed Worker-auth counters keyed by a salted hash of CF-Connecting-IP.
-- Raw IP addresses and credentials are never stored.
CREATE TABLE IF NOT EXISTS auth_failures (
  ip_hash TEXT PRIMARY KEY,
  window_started INTEGER NOT NULL,
  failures INTEGER NOT NULL DEFAULT 0 CHECK (failures >= 0),
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_auth_failures_updated ON auth_failures(updated_at);
