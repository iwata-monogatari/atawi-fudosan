CREATE TABLE IF NOT EXISTS appraisal_requests (
  id TEXT PRIMARY KEY,
  received_date TEXT NOT NULL,
  municipality TEXT NOT NULL,
  property_type TEXT NOT NULL,
  address TEXT NOT NULL,
  customer_name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '受付',
  published INTEGER NOT NULL DEFAULT 0 CHECK (published IN (0,1)),
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS appraisal_public_date ON appraisal_requests(published,received_date DESC,created_at DESC,id DESC);
CREATE TABLE IF NOT EXISTS appraisal_login_attempts (
  key TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
