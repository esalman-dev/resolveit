-- Password reset: the table of emailed reset links, and "password_reset" in the account history.
-- schema.sql has the same changes, for new databases.

CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id         INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at    TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_user_id ON password_reset_tokens(user_id);

ALTER TABLE account_events DROP CONSTRAINT account_events_action_check;
ALTER TABLE account_events ADD CONSTRAINT account_events_action_check
    CHECK (action IN ('role_changed', 'disabled', 'enabled', 'renamed', 'password_changed', 'password_reset'));
