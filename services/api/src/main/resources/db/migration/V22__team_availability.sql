-- Official teams announcing that they are available to play (T02).
-- TEAM_LFO: the team looks for an opponent. TEAM_LTP: the team is open to an invitation to play.
CREATE TABLE team_availability (
    id UUID PRIMARY KEY,
    team_id UUID NOT NULL REFERENCES official_teams(id) ON DELETE CASCADE,
    created_by_user_id UUID NOT NULL REFERENCES users(id),
    activity_slug VARCHAR(80) NOT NULL REFERENCES activities(slug),
    mode VARCHAR(16) NOT NULL CHECK (mode IN ('TEAM_LFO', 'TEAM_LTP')),
    format_code VARCHAR(40),
    city VARCHAR(120),
    platform VARCHAR(80),
    message VARCHAR(280),
    status VARCHAR(16) NOT NULL CHECK (status IN ('OPEN', 'CLOSED', 'EXPIRED')),
    available_from TIMESTAMP WITH TIME ZONE,
    available_until TIMESTAMP WITH TIME ZONE,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CHECK ((available_from IS NULL) = (available_until IS NULL)),
    CHECK (available_from IS NULL OR available_until > available_from)
);

CREATE INDEX team_availability_activity_status_idx
    ON team_availability(activity_slug, status, expires_at);
CREATE INDEX team_availability_team_status_idx
    ON team_availability(team_id, status);
