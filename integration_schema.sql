CREATE TABLE IF NOT EXISTS integration_oauth_states (
  state_hash TEXT PRIMARY KEY,
  provider TEXT NOT NULL CHECK (provider IN ('google','spotify')),
  payload_enc TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS integration_oauth_states_expiry ON integration_oauth_states(expires_at);
CREATE TABLE IF NOT EXISTS integration_connections (
  provider TEXT PRIMARY KEY CHECK (provider IN ('google-drive','google-gmail','spotify')),
  account TEXT NOT NULL DEFAULT '',
  token_enc TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT '',
  expires_at INTEGER NOT NULL,
  updated_at TEXT NOT NULL
);
