CREATE TABLE player_activity_ranks (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    activity_slug VARCHAR(80) NOT NULL REFERENCES activities(slug),
    rank_code VARCHAR(40) NOT NULL,
    score INTEGER,
    verified_at TIMESTAMP WITH TIME ZONE,
    source VARCHAR(24) NOT NULL CHECK (source IN ('ADMIN', 'MATCH_RESULT', 'EXTERNAL')),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    PRIMARY KEY (user_id, activity_slug)
);

CREATE INDEX player_activity_ranks_activity_rank_idx
    ON player_activity_ranks(activity_slug, rank_code);
