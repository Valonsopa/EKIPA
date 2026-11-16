ALTER TABLE availability_posts ADD COLUMN available_from TIMESTAMP WITH TIME ZONE;
ALTER TABLE availability_posts ADD COLUMN available_until TIMESTAMP WITH TIME ZONE;
ALTER TABLE availability_posts ADD COLUMN platform VARCHAR(80);

ALTER TABLE availability_posts
    ADD CONSTRAINT availability_posts_window_check CHECK (
        (available_from IS NULL AND available_until IS NULL)
        OR (available_from IS NOT NULL AND available_until IS NOT NULL AND available_until > available_from)
    );

CREATE INDEX availability_posts_platform_window_idx
    ON availability_posts(activity_slug, status, platform, available_from, available_until);
