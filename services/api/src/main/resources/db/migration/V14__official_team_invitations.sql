CREATE TABLE official_team_invitations (
    id UUID PRIMARY KEY,
    team_id UUID NOT NULL REFERENCES official_teams(id) ON DELETE CASCADE,
    inviter_user_id UUID NOT NULL REFERENCES users(id),
    invitee_user_id UUID NOT NULL REFERENCES users(id),
    status VARCHAR(16) NOT NULL CHECK (status IN ('PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED', 'EXPIRED')),
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    UNIQUE (team_id, invitee_user_id)
);

CREATE INDEX official_team_invitations_inbox_idx
    ON official_team_invitations(invitee_user_id, status, expires_at);
CREATE INDEX official_team_invitations_outbox_idx
    ON official_team_invitations(inviter_user_id, status, created_at);
