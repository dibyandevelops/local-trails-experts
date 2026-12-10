CREATE TABLE IF NOT EXISTS admin_password_actions (
  id BIGSERIAL PRIMARY KEY,
  admin_user_id UUID NOT NULL,
  target_user_id UUID NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('set_password', 'send_reset_link')),
  result TEXT NOT NULL CHECK (result IN ('pending', 'completed', 'email_sent', 'email_failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_password_actions_target_created
  ON admin_password_actions (target_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_admin_password_actions_admin_created
  ON admin_password_actions (admin_user_id, created_at DESC);
