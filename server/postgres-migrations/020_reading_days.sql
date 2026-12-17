CREATE TABLE reading_days (
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
 day TEXT NOT NULL,
 start_page INTEGER NOT NULL,
 peak INTEGER NOT NULL,
 completed INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(user_id,day,book_id)
);
REVOKE ALL ON reading_days FROM PUBLIC,anon,authenticated,service_role,authenticator;
ALTER TABLE reading_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE reading_days FORCE ROW LEVEL SECURITY;
CREATE POLICY shelves_backend_only ON reading_days AS RESTRICTIVE FOR ALL TO PUBLIC USING (false) WITH CHECK (false);
