-- Cloudflare D1 (SQLite) Schema for Resume Visitor Telemetry

CREATE TABLE IF NOT EXISTS sessions (
  session_id TEXT PRIMARY KEY,
  visitor_id TEXT NOT NULL,
  started_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  duration_sec INTEGER NOT NULL DEFAULT 0,
  ref_tag TEXT NOT NULL DEFAULT '',
  utm_source TEXT NOT NULL DEFAULT '',
  utm_medium TEXT NOT NULL DEFAULT '',
  utm_campaign TEXT NOT NULL DEFAULT '',
  referrer TEXT NOT NULL DEFAULT '',
  device_type TEXT NOT NULL DEFAULT '',
  os_browser TEXT NOT NULL DEFAULT '',
  screen_size TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT '',
  max_resume_pct INTEGER NOT NULL DEFAULT 0,
  max_cover_pct INTEGER NOT NULL DEFAULT 0,
  opened_resume INTEGER NOT NULL DEFAULT 0,
  opened_cover INTEGER NOT NULL DEFAULT 0,
  opened_qa INTEGER NOT NULL DEFAULT 0,
  lit_candles TEXT NOT NULL DEFAULT '[]',
  event_count INTEGER NOT NULL DEFAULT 0,
  memo TEXT NOT NULL DEFAULT '',
  is_starred INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  event_name TEXT NOT NULL,
  event_label TEXT NOT NULL DEFAULT '',
  meta_json TEXT NOT NULL DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_sessions_started_at ON sessions(started_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_ref_tag ON sessions(ref_tag);
CREATE INDEX IF NOT EXISTS idx_events_session_id ON events(session_id, id ASC);
