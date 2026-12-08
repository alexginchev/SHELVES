CREATE TABLE admin_owner (
 slot INTEGER PRIMARY KEY CHECK(slot=1),
 user_id TEXT UNIQUE REFERENCES users(id) ON DELETE SET NULL
);
INSERT INTO admin_owner(slot,user_id) SELECT 1,id FROM users WHERE lower(username)='alexginchev';
CREATE TABLE admin_messages (
 id TEXT PRIMARY KEY,
 case_kind TEXT NOT NULL CHECK(case_kind IN ('support','report','account','content')),
 case_id TEXT NOT NULL,
 actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
 actor_name TEXT NOT NULL,
 recipient TEXT NOT NULL,
 subject TEXT NOT NULL,
 message TEXT NOT NULL,
 decision TEXT NOT NULL,
 delivery TEXT NOT NULL DEFAULT 'pending' CHECK(delivery IN ('pending','sending','sent','failed','uncertain')),
 created_at TEXT NOT NULL,
 attempted_at TEXT,
 lease_until BIGINT NOT NULL DEFAULT 0,
 payload TEXT,
 provider_id TEXT
);
CREATE INDEX admin_messages_case ON admin_messages(case_kind,case_id,created_at);
CREATE INDEX admin_messages_delivery ON admin_messages(delivery,created_at);

ALTER TABLE reports DROP CONSTRAINT reports_status_check;
ALTER TABLE reports ADD CONSTRAINT reports_status_check CHECK(status IN ('open','dismissed','removed','resolved'));
