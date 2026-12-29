-- Draft schema for match history. NOT ACTIVE: no database provider is
-- selected, no migration runs, and all history routes stay behind the
-- default-off feature flags until the owner approves a payment system and
-- a user data storage plan.

CREATE TABLE IF NOT EXISTS matches (
  id UUID PRIMARY KEY,
  room_code VARCHAR(8) NOT NULL,
  mode VARCHAR(16) NOT NULL DEFAULT 'private',
  rules_version VARCHAR(32) NOT NULL,
  content_hash VARCHAR(64) NOT NULL,
  round INTEGER NOT NULL,
  round_limit INTEGER,
  end_reason VARCHAR(16) NOT NULL,
  winner_seat INTEGER,
  started_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- One row per logged-in participant. Guest seats are stored in match_seats
-- with account_id NULL. Account deletion removes only that account's
-- participant row and anonymises its seat; shared matches stay for others.
CREATE TABLE IF NOT EXISTS match_participants (
  match_id UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  account_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  seat INTEGER NOT NULL,
  PRIMARY KEY (match_id, account_id)
);

CREATE INDEX IF NOT EXISTS match_participants_account_idx
  ON match_participants(account_id);

CREATE TABLE IF NOT EXISTS match_seats (
  match_id UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  seat INTEGER NOT NULL,
  account_id UUID REFERENCES users(id) ON DELETE SET NULL,
  display_name VARCHAR(24) NOT NULL,
  is_bot BOOLEAN NOT NULL DEFAULT FALSE,
  bankrupt BOOLEAN NOT NULL DEFAULT FALSE,
  is_winner BOOLEAN NOT NULL DEFAULT FALSE,
  final_cash INTEGER NOT NULL,
  final_net_worth INTEGER NOT NULL,
  titles INTEGER NOT NULL DEFAULT 0,
  buildings INTEGER NOT NULL DEFAULT 0,
  stats JSONB NOT NULL DEFAULT '{}'::jsonb,
  PRIMARY KEY (match_id, seat)
);

CREATE INDEX IF NOT EXISTS match_seats_account_idx ON match_seats(account_id);
CREATE INDEX IF NOT EXISTS matches_ended_at_idx ON matches(ended_at DESC);
