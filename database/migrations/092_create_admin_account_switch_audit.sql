CREATE TABLE IF NOT EXISTS admin_account_switch_sessions (
  id UUID PRIMARY KEY,
  admin_user_id UUID NOT NULL,
  target_user_id UUID NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('preview', 'action')),
  reason TEXT NOT NULL CHECK (char_length(reason) BETWEEN 8 AND 500),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  ended_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_admin_account_switch_sessions_admin_started
  ON admin_account_switch_sessions (admin_user_id, started_at DESC);

CREATE INDEX IF NOT EXISTS idx_admin_account_switch_sessions_target_started
  ON admin_account_switch_sessions (target_user_id, started_at DESC);

CREATE TABLE IF NOT EXISTS admin_account_switch_actions (
  id BIGSERIAL PRIMARY KEY,
  session_id UUID NOT NULL REFERENCES admin_account_switch_sessions(id) ON DELETE CASCADE,
  method TEXT NOT NULL,
  path TEXT NOT NULL,
  decision TEXT NOT NULL CHECK (decision IN ('allowed', 'blocked_read_only', 'blocked_sensitive')),
  attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_account_switch_actions_session_attempted
  ON admin_account_switch_actions (session_id, attempted_at DESC);
