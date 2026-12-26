-- No genealogy, credentials or existing accounts are replaced.
CREATE TABLE IF NOT EXISTS account_access (
 actor TEXT PRIMARY KEY,
 policy TEXT NOT NULL,
 version INTEGER NOT NULL DEFAULT 1,
 updated_at TEXT NOT NULL,
 updated_by TEXT NOT NULL
);
-- Accounts without a policy receive focused access, never full access by default.

-- Existing family sessions must reload under the new policy. Owner is untouched.
UPDATE login_accounts SET auth_version=auth_version+1
 WHERE role<>'owner' AND NOT EXISTS(SELECT 1 FROM account_access WHERE actor='account:'||login_accounts.id);
DELETE FROM login_sessions WHERE EXISTS(SELECT 1 FROM login_accounts a WHERE a.id=login_sessions.account_id AND a.auth_version<>login_sessions.auth_version);
INSERT OR IGNORE INTO account_access(actor,policy,version,updated_at,updated_by)
 SELECT 'account:'||id,'{"mode":"focused","includeIds":[],"excludeIds":[],"sourceIds":[],"assetPaths":[],"shareNotes":false}',1,strftime('%Y-%m-%dT%H:%M:%fZ','now'),'migration:0005' FROM login_accounts WHERE role<>'owner';
INSERT OR IGNORE INTO account_access(actor,policy,version,updated_at,updated_by)
 SELECT email,'{"mode":"focused","includeIds":[],"excludeIds":[],"sourceIds":[],"assetPaths":[],"shareNotes":false}',1,strftime('%Y-%m-%dT%H:%M:%fZ','now'),'migration:0005' FROM members;
