-- Growth Center — Postgres schema (run once in Supabase SQL editor)
-- Compatible with Supabase free tier

CREATE TABLE IF NOT EXISTS team (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS campaigns (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  channel TEXT NOT NULL,
  segment TEXT CHECK(segment IN ('warm','cold')) DEFAULT 'cold',
  owner_id TEXT REFERENCES team(id),
  objective TEXT,
  budget_inr INTEGER DEFAULT 0,
  planned_start TEXT,
  planned_end TEXT,
  status TEXT CHECK(status IN ('active','paused','stopped')) DEFAULT 'active',
  idea_rank INTEGER,
  scale_rule TEXT,
  change_rule TEXT,
  stop_rule TEXT,
  created_at TEXT DEFAULT TO_CHAR(NOW() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"')
);

CREATE TABLE IF NOT EXISTS brands (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  industry TEXT,
  owner_id TEXT REFERENCES team(id),
  qualification_status TEXT,
  source_campaign_id TEXT REFERENCES campaigns(id),
  created_at TEXT DEFAULT TO_CHAR(NOW() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"')
);

CREATE TABLE IF NOT EXISTS contacts (
  id TEXT PRIMARY KEY,
  brand_id TEXT REFERENCES brands(id),
  name TEXT NOT NULL,
  job_title TEXT
);

CREATE TABLE IF NOT EXISTS interactions (
  id TEXT PRIMARY KEY,
  brand_id TEXT REFERENCES brands(id),
  contact_id TEXT REFERENCES contacts(id),
  campaign_id TEXT REFERENCES campaigns(id),
  event_type TEXT NOT NULL,
  outcome TEXT,
  occurred_at TEXT,
  attempt_id TEXT
);

CREATE TABLE IF NOT EXISTS opportunities (
  id TEXT PRIMARY KEY,
  brand_id TEXT REFERENCES brands(id),
  campaign_id TEXT REFERENCES campaigns(id),
  name TEXT NOT NULL,
  support_type TEXT CHECK(support_type IN ('cash','in_kind')) DEFAULT 'cash',
  stage TEXT CHECK(stage IN ('prospecting','contacted','proposal_sent','negotiating','partner_confirmed','lost','withdrawn')) DEFAULT 'prospecting',
  proposed_value_inr INTEGER DEFAULT 0,
  confirmed_value_inr INTEGER DEFAULT 0,
  cash_received_inr INTEGER DEFAULT 0,
  cash_due_date TEXT,
  owner_id TEXT REFERENCES team(id),
  created_at TEXT DEFAULT TO_CHAR(NOW() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"'),
  stage_updated_at TEXT DEFAULT TO_CHAR(NOW() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"')
);

CREATE TABLE IF NOT EXISTS opportunity_history (
  id TEXT PRIMARY KEY,
  opportunity_id TEXT REFERENCES opportunities(id),
  stage TEXT NOT NULL,
  proposed_value_inr INTEGER DEFAULT 0,
  confirmed_value_inr INTEGER DEFAULT 0,
  effective_at TEXT DEFAULT TO_CHAR(NOW() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"')
);

CREATE TABLE IF NOT EXISTS targets (
  id BIGSERIAL PRIMARY KEY,
  effective_at TEXT NOT NULL,
  qualified_brands_goal INTEGER,
  confirmed_partnerships_goal INTEGER,
  cash_target_inr INTEGER,
  scenario TEXT DEFAULT 'base',
  target_version TEXT
);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  campaign_id TEXT REFERENCES campaigns(id),
  opportunity_id TEXT REFERENCES opportunities(id),
  owner_id TEXT REFERENCES team(id),
  due_date TEXT,
  status TEXT CHECK(status IN ('todo','doing','done')) DEFAULT 'todo',
  priority TEXT DEFAULT 'medium',
  created_by TEXT CHECK(created_by IN ('user','ai')) DEFAULT 'user',
  source_insight TEXT,
  created_at TEXT DEFAULT TO_CHAR(NOW() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"')
);

CREATE TABLE IF NOT EXISTS assumptions (
  key TEXT PRIMARY KEY,
  value DOUBLE PRECISION NOT NULL,
  note TEXT
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT DEFAULT TO_CHAR(NOW() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"')
);

CREATE TABLE IF NOT EXISTS pending_actions (
  id TEXT PRIMARY KEY,
  action_type TEXT NOT NULL,
  payload TEXT NOT NULL,
  description TEXT,
  status TEXT CHECK(status IN ('pending','confirmed','rejected')) DEFAULT 'pending',
  created_at TEXT DEFAULT TO_CHAR(NOW() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"')
);

CREATE TABLE IF NOT EXISTS qualification_history (
  id TEXT PRIMARY KEY,
  brand_id TEXT REFERENCES brands(id),
  status TEXT,
  effective_at TEXT
);
