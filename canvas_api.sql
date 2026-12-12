-- Encrypted, read-only Canvas API credential and expiry/reminder metadata.
-- Assignment descriptions are fetched on demand and are not stored in D1.
CREATE TABLE IF NOT EXISTS canvas_api_config (
  id TEXT PRIMARY KEY CHECK (id = 'default'),
  token_enc TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  connected_at TEXT NOT NULL,
  last_sync_at TEXT NOT NULL DEFAULT '',
  last_error TEXT,
  expiry_reminder_sent_for TEXT
);
