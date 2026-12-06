-- Photo posts after a match ("stories"): seen by the poster's friends for 24 hours, then removed.
CREATE TABLE stories (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    match_id UUID REFERENCES matches(id) ON DELETE SET NULL,
    caption VARCHAR(200),
    storage_key VARCHAR(300) NOT NULL,
    width INTEGER NOT NULL,
    height INTEGER NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX stories_user_expires_idx ON stories (user_id, expires_at);
CREATE INDEX stories_expires_idx ON stories (expires_at);

CREATE TABLE story_views (
    story_id UUID NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
    viewer_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    seen_at TIMESTAMP WITH TIME ZONE NOT NULL,
    PRIMARY KEY (story_id, viewer_user_id)
);

CREATE INDEX story_views_viewer_idx ON story_views (viewer_user_id);

-- A story can be reported (V40 named this constraint, so plain SQL works on H2 and PostgreSQL).
ALTER TABLE moderation_reports DROP CONSTRAINT moderation_reports_target_type_check;
ALTER TABLE moderation_reports ADD CONSTRAINT moderation_reports_target_type_check
    CHECK (target_type IN ('USER', 'POST', 'MATCH', 'TEAM', 'MESSAGE', 'STORY'));
