CREATE TABLE availability_invitations (
    id UUID PRIMARY KEY,
    availability_id UUID NOT NULL REFERENCES availability_posts(id) ON DELETE CASCADE,
    inviter_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    invitee_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status VARCHAR(16) NOT NULL CHECK (status IN ('PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED')),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CHECK (inviter_user_id <> invitee_user_id),
    UNIQUE (availability_id, invitee_user_id)
);

CREATE INDEX availability_invitations_invitee_status_idx
    ON availability_invitations(invitee_user_id, status, updated_at);
CREATE INDEX availability_invitations_inviter_status_idx
    ON availability_invitations(inviter_user_id, status, updated_at);
