CREATE TABLE IF NOT EXISTS grapro_users (
  google_sub TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  name TEXT NOT NULL DEFAULT '',
  picture TEXT NOT NULL DEFAULT '',
  nickname TEXT NOT NULL DEFAULT '',
  timezone TEXT NOT NULL DEFAULT 'UTC',
  preferences JSONB NOT NULL DEFAULT '{"notifications":{"enabled":false,"reminderTime":"19:00"}}'::jsonb,
  last_active_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS grapro_progress (
  google_sub TEXT PRIMARY KEY REFERENCES grapro_users(google_sub) ON DELETE CASCADE,
  progress JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS grapro_push_subscriptions (
  id BIGSERIAL PRIMARY KEY,
  google_sub TEXT NOT NULL REFERENCES grapro_users(google_sub) ON DELETE CASCADE,
  endpoint TEXT NOT NULL,
  subscription JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(google_sub, endpoint)
);
CREATE TABLE IF NOT EXISTS grapro_activity_days (
  google_sub TEXT NOT NULL REFERENCES grapro_users(google_sub) ON DELETE CASCADE,
  local_date DATE NOT NULL,
  timezone TEXT NOT NULL,
  event_keys TEXT[] NOT NULL,
  event_types TEXT[] NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY(google_sub, local_date)
);
CREATE TABLE IF NOT EXISTS grapro_notification_log (
  google_sub TEXT NOT NULL REFERENCES grapro_users(google_sub) ON DELETE CASCADE,
  local_date DATE NOT NULL,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY(google_sub, local_date)
);
