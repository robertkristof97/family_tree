CREATE TABLE IF NOT EXISTS login_accounts (
 id TEXT PRIMARY KEY,
 username TEXT NOT NULL UNIQUE,
 name TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('owner','editor','viewer')),
 person_id TEXT,
 active INTEGER NOT NULL DEFAULT 1,
 password_salt TEXT NOT NULL,
 password_hash TEXT NOT NULL,
 auth_version INTEGER NOT NULL DEFAULT 1,
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS login_sessions (
 digest TEXT PRIMARY KEY,
 account_id TEXT NOT NULL,
 auth_version INTEGER NOT NULL,
 expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS login_sessions_account ON login_sessions(account_id);
CREATE TABLE IF NOT EXISTS login_limits (
 key TEXT PRIMARY KEY,
 attempts INTEGER NOT NULL,
 expires_at INTEGER NOT NULL
);
