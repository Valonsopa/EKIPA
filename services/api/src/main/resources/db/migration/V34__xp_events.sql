-- T17: append-only participation XP, separate from Elo. A row is never updated except to record a reversal.
CREATE TABLE player_xp_events (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users (id),
    event_key VARCHAR(80) NOT NULL,
    kind VARCHAR(30) NOT NULL,
    points INTEGER NOT NULL,
    match_id UUID,
    activity_slug VARCHAR(80),
    occurred_at TIMESTAMP WITH TIME ZONE NOT NULL,
    reversed_at TIMESTAMP WITH TIME ZONE,
    reversed_by UUID,
    reversed_reason VARCHAR(200),
    CONSTRAINT uq_xp_event_key UNIQUE (user_id, event_key),
    CONSTRAINT ck_xp_points CHECK (points >= 0)
);
CREATE INDEX player_xp_user_time_idx ON player_xp_events (user_id, occurred_at);
CREATE INDEX player_xp_activity_time_idx ON player_xp_events (activity_slug, occurred_at);
