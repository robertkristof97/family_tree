CREATE TABLE tree_state (
 id INTEGER PRIMARY KEY CHECK(id=1),
 revision INTEGER NOT NULL DEFAULT 0,
 generation TEXT NOT NULL DEFAULT 'empty',
 metadata TEXT NOT NULL DEFAULT '{}',
 last_operation TEXT NOT NULL DEFAULT '',
 updated_at TEXT NOT NULL DEFAULT '',
 updated_by TEXT NOT NULL DEFAULT ''
);
INSERT INTO tree_state(id) VALUES(1);
CREATE TABLE entities (
 generation TEXT NOT NULL,
 collection TEXT NOT NULL CHECK(collection IN ('people','relations','sources','reviews','trash')),
 id TEXT NOT NULL,
 payload TEXT NOT NULL,
 byte_len INTEGER NOT NULL,
 PRIMARY KEY(generation,collection,id)
);
CREATE TABLE members (
 email TEXT PRIMARY KEY,
 role TEXT NOT NULL CHECK(role IN ('editor','viewer')),
 active INTEGER NOT NULL DEFAULT 1,
 preferred_person TEXT,
 created_at TEXT NOT NULL
);
CREATE TABLE import_jobs (
 generation TEXT PRIMARY KEY,
 actor TEXT NOT NULL,
 base_revision INTEGER NOT NULL,
 metadata TEXT NOT NULL,
 created_at TEXT NOT NULL
);
CREATE TABLE audit_log (
 operation TEXT PRIMARY KEY,
 revision INTEGER NOT NULL,
 actor TEXT NOT NULL,
 at TEXT NOT NULL,
 summary TEXT NOT NULL
);
CREATE TABLE backup_slots (
 slot INTEGER PRIMARY KEY CHECK(slot BETWEEN 0 AND 6),
 day TEXT NOT NULL,
 revision INTEGER NOT NULL,
 metadata TEXT NOT NULL,
 created_at TEXT NOT NULL
);
CREATE TABLE backup_entities (
 slot INTEGER NOT NULL,
 collection TEXT NOT NULL,
 id TEXT NOT NULL,
 payload TEXT NOT NULL,
 byte_len INTEGER NOT NULL,
 PRIMARY KEY(slot,collection,id)
);

CREATE TABLE preferences (email TEXT PRIMARY KEY,person_id TEXT NOT NULL);
