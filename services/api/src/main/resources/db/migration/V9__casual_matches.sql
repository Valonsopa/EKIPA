CREATE TABLE matches (
    id UUID PRIMARY KEY,
    owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    activity_slug VARCHAR(80) NOT NULL REFERENCES activities(slug),
    title VARCHAR(120) NOT NULL,
    description VARCHAR(500),
    start_at TIMESTAMP WITH TIME ZONE NOT NULL,
    end_at TIMESTAMP WITH TIME ZONE NOT NULL,
    max_players SMALLINT NOT NULL CHECK (max_players BETWEEN 2 AND 64),
    status VARCHAR(16) NOT NULL CHECK (status IN ('OPEN', 'FULL', 'CANCELLED')),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT matches_valid_window CHECK (end_at > start_at)
);

CREATE TABLE match_participants (
    match_id UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    joined_at TIMESTAMP WITH TIME ZONE NOT NULL,
    PRIMARY KEY (match_id, user_id)
);

CREATE TABLE match_waitlist (
    match_id UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    PRIMARY KEY (match_id, user_id)
);

CREATE INDEX matches_activity_start_idx ON matches(activity_slug, status, start_at);
CREATE INDEX match_participants_user_idx ON match_participants(user_id, match_id);
CREATE INDEX match_waitlist_fifo_idx ON match_waitlist(match_id, created_at, user_id);
