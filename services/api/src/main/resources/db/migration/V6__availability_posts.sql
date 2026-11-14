CREATE TABLE availability_posts (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    activity_slug VARCHAR(80) NOT NULL REFERENCES activities(slug),
    mode VARCHAR(32) NOT NULL CHECK (mode IN ('PLAYER_LFG', 'INDIVIDUAL_LTP')),
    message VARCHAR(280),
    visibility VARCHAR(16) NOT NULL CHECK (visibility IN ('PUBLIC', 'FRIENDS', 'PRIVATE')),
    status VARCHAR(16) NOT NULL CHECK (status IN ('OPEN', 'CLOSED', 'EXPIRED')),
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX availability_posts_activity_expiry_idx
    ON availability_posts(activity_slug, status, expires_at);
CREATE INDEX availability_posts_user_status_idx
    ON availability_posts(user_id, status, expires_at);
