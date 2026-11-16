CREATE TABLE match_invitations (
    id UUID PRIMARY KEY,
    match_id UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
    inviter_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    invitee_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status VARCHAR(16) NOT NULL CHECK (status IN ('PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED')),
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CHECK (inviter_user_id <> invitee_user_id),
    UNIQUE (match_id, invitee_user_id)
);

CREATE INDEX match_invitations_invitee_status_idx
    ON match_invitations(invitee_user_id, status, updated_at);
CREATE INDEX match_invitations_inviter_status_idx
    ON match_invitations(inviter_user_id, status, updated_at);
