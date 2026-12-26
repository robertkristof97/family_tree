-- Apply once to an existing password-edition database when switching to Pages.
ALTER TABLE backup_slots ADD COLUMN sequence INTEGER NOT NULL DEFAULT 0;
CREATE TABLE backup_counter (
 id INTEGER PRIMARY KEY CHECK(id=1),
 sequence INTEGER NOT NULL DEFAULT 0
);
INSERT INTO backup_counter(id,sequence) VALUES(1,0);
