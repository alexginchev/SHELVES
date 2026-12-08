CREATE TABLE support_requests (
 id TEXT PRIMARY KEY,
 user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
 name TEXT NOT NULL,
 email TEXT NOT NULL,
 topic TEXT NOT NULL CHECK(topic IN ('account','library','discovery','bug','feedback')),
 message TEXT NOT NULL,
 context TEXT NOT NULL DEFAULT '',
 app_version TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','closed')),
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 updated_by TEXT REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX support_requests_status_created ON support_requests(status,created_at);
