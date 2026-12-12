-- Cached on-demand flashcards and quizzes generated from saved Gemini study notes.
CREATE TABLE IF NOT EXISTS research_study_mode (
  job_id TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'generating' CHECK (status IN ('generating','completed','failed')),
  set_json TEXT NOT NULL DEFAULT '',
  error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_research_study_mode_status_updated
  ON research_study_mode (status, updated_at DESC);
