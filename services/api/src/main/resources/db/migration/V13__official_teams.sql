CREATE TABLE team_creator_licenses (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    activity_slug VARCHAR(80) NOT NULL REFERENCES activities(slug),
    granted_at TIMESTAMP WITH TIME ZONE NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE,
    UNIQUE (user_id, activity_slug)
);

CREATE TABLE official_teams (
    id UUID PRIMARY KEY,
    owner_user_id UUID NOT NULL REFERENCES users(id),
    activity_slug VARCHAR(80) NOT NULL REFERENCES activities(slug),
    name VARCHAR(100) NOT NULL,
    name_normalized VARCHAR(100) NOT NULL,
    description VARCHAR(500),
    status VARCHAR(16) NOT NULL CHECK (status IN ('PENDING', 'ACTIVE', 'ARCHIVED')),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE UNIQUE INDEX official_teams_activity_name_idx
    ON official_teams(activity_slug, name_normalized);
CREATE INDEX official_teams_activity_status_idx
    ON official_teams(activity_slug, status, created_at);

CREATE TABLE official_team_memberships (
    team_id UUID NOT NULL REFERENCES official_teams(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    activity_slug VARCHAR(80) NOT NULL REFERENCES activities(slug),
    role VARCHAR(16) NOT NULL CHECK (role IN ('OWNER', 'CAPTAIN', 'MEMBER')),
    joined_at TIMESTAMP WITH TIME ZONE NOT NULL,
    PRIMARY KEY (team_id, user_id),
    UNIQUE (user_id, activity_slug)
);
