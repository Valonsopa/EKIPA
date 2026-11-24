CREATE TABLE user_roles (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_code VARCHAR(32) NOT NULL CHECK (role_code IN ('SUPER_ADMIN')),
    granted_at TIMESTAMP WITH TIME ZONE NOT NULL,
    granted_by UUID REFERENCES users(id),
    PRIMARY KEY (user_id, role_code)
);

ALTER TABLE team_creator_licenses ADD COLUMN granted_by UUID REFERENCES users(id);
ALTER TABLE team_creator_licenses ADD COLUMN grant_reason VARCHAR(500);
ALTER TABLE team_creator_licenses ADD COLUMN revoked_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE team_creator_licenses ADD COLUMN revoked_by UUID REFERENCES users(id);

CREATE TABLE team_creator_license_events (
    id UUID PRIMARY KEY,
    license_id UUID NOT NULL REFERENCES team_creator_licenses(id),
    actor_user_id UUID NOT NULL REFERENCES users(id),
    target_user_id UUID NOT NULL REFERENCES users(id),
    activity_slug VARCHAR(80) NOT NULL REFERENCES activities(slug),
    action VARCHAR(16) NOT NULL CHECK (action IN ('GRANTED', 'REVOKED')),
    license_expires_at TIMESTAMP WITH TIME ZONE,
    reason VARCHAR(500) NOT NULL,
    occurred_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX team_creator_license_events_license_idx
    ON team_creator_license_events(license_id, occurred_at DESC);
