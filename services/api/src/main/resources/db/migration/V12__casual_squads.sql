CREATE TABLE casual_squads (
    id UUID PRIMARY KEY,
    owner_user_id UUID NOT NULL REFERENCES users(id),
    activity_slug VARCHAR(80) NOT NULL REFERENCES activities(slug),
    format_code VARCHAR(40) NOT NULL,
    name VARCHAR(100) NOT NULL,
    description VARCHAR(500),
    max_members INTEGER NOT NULL CHECK (max_members BETWEEN 2 AND 16),
    status VARCHAR(16) NOT NULL CHECK (status IN ('OPEN', 'FULL', 'CANCELLED')),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    FOREIGN KEY (activity_slug, format_code)
        REFERENCES activity_formats(activity_slug, code)
);

CREATE INDEX casual_squads_activity_status_idx
    ON casual_squads(activity_slug, status, created_at);

CREATE TABLE casual_squad_members (
    squad_id UUID NOT NULL REFERENCES casual_squads(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(16) NOT NULL CHECK (role IN ('OWNER', 'MEMBER')),
    status VARCHAR(16) NOT NULL CHECK (status IN ('ACTIVE', 'LEFT')),
    joined_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    PRIMARY KEY (squad_id, user_id)
);

CREATE INDEX casual_squad_members_user_status_idx
    ON casual_squad_members(user_id, status, squad_id);
