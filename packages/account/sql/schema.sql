-- Draft schema for the later accounts and storage phase.
-- NOT ACTIVE: no database provider is selected, no migration runs, and all
-- accounts / history routes stay behind the default-off feature flags until
-- the owner approves a payment system and a user data storage plan.

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY,
  user_id VARCHAR(20) NOT NULL UNIQUE,
  display_name VARCHAR(24) NOT NULL,
  password_hash TEXT NOT NULL,
  recovery_code_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT users_user_id_format CHECK (user_id ~ '^[a-z][a-z0-9_]{3,19}$')
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash CHAR(64) PRIMARY KEY,
  account_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS sessions_account_id_idx ON sessions(account_id);
CREATE INDEX IF NOT EXISTS sessions_expires_at_idx ON sessions(expires_at);
