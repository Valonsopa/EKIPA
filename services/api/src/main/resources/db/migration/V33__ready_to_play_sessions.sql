-- T15: the Home "Ready to Play" toggle is a quick session over the existing availability posts.
ALTER TABLE availability_posts ADD COLUMN quick_session BOOLEAN NOT NULL DEFAULT FALSE;
CREATE INDEX availability_posts_quick_idx ON availability_posts(user_id, quick_session, status);
