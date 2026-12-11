CREATE TABLE IF NOT EXISTS research_jobs (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Web Research',
  status TEXT NOT NULL DEFAULT 'queued',
  tavily_request_id TEXT,
  report TEXT,
  sources_json TEXT NOT NULL DEFAULT '[]',
  error TEXT,
  usage_credits INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_research_jobs_created_at
  ON research_jobs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_research_jobs_status_updated
  ON research_jobs (status, updated_at ASC);
