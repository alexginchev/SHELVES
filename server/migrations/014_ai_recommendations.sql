ALTER TABLE reading_preferences ADD COLUMN ai_enabled INTEGER NOT NULL DEFAULT 0 CHECK(ai_enabled IN (0,1));

CREATE TABLE ai_recommendation_cache (
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 fingerprint TEXT NOT NULL,
 items TEXT NOT NULL,
 generated_at INTEGER NOT NULL
);
