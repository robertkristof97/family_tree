New forward-only migrations go here, starting at 0007_description.sql.
The six historical SQL files are in ../legacy and deliberately excluded from
Wrangler's migration runner. Existing databases were installed by hand; replaying
those files would attempt to recreate populated tables. New empty databases can
be initialized with build/schema.sql. Never apply that baseline to a live DB.
