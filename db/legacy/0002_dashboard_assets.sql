-- Only the dashboard edition uses this table; portrait backups remain in entities.
CREATE TABLE IF NOT EXISTS site_reference_assets (
 path TEXT PRIMARY KEY,
 mime TEXT NOT NULL,
 base64 TEXT NOT NULL
);
