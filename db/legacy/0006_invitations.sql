-- Invitation tokens are stored only as SHA-256 digests. No passwords or email drafts.
CREATE TABLE IF NOT EXISTS account_invitations (
 id TEXT PRIMARY KEY,
 account_id TEXT NOT NULL REFERENCES login_accounts(id) ON DELETE CASCADE,
 token_digest TEXT NOT NULL UNIQUE,
 auth_version INTEGER NOT NULL,
 expires_at INTEGER NOT NULL,
 used_at TEXT,
 created_at TEXT NOT NULL,
 created_by TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS account_invitations_account ON account_invitations(account_id);
