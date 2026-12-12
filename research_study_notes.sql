-- Separate on-demand Gemini study notes for completed Tavily research jobs.
-- This does not alter or replace research_jobs, research, integration, or weather tables.
CREATE TABLE IF NOT EXISTS research_study_notes (
  job_id TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'generating' CHECK (status IN ('generating','completed','failed')),
  notes TEXT NOT NULL DEFAULT '',
  error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_research_study_notes_status_updated
  ON research_study_notes (status, updated_at DESC);
