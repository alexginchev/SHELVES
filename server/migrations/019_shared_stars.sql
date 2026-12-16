-- Only explicit opt-in contributes a library rating to the public score.
ALTER TABLE reading ADD COLUMN share_rating INTEGER NOT NULL DEFAULT 0 CHECK (share_rating IN (0,1));
CREATE INDEX shared_stars_by_book ON reading(book_id,user_id) WHERE share_rating=1;
