CREATE TABLE friend_requests (
    id UUID PRIMARY KEY,
    low_user_id UUID NOT NULL REFERENCES users(id),
    high_user_id UUID NOT NULL REFERENCES users(id),
    requester_user_id UUID NOT NULL REFERENCES users(id),
    recipient_user_id UUID NOT NULL REFERENCES users(id),
    status VARCHAR(16) NOT NULL CHECK (status IN ('PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED')),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (low_user_id <> high_user_id),
    CHECK (requester_user_id <> recipient_user_id),
    UNIQUE (low_user_id, high_user_id)
);

CREATE INDEX friend_requests_recipient_status_idx
    ON friend_requests(recipient_user_id, status);
CREATE INDEX friend_requests_requester_status_idx
    ON friend_requests(requester_user_id, status);

CREATE TABLE friendships (
    low_user_id UUID NOT NULL REFERENCES users(id),
    high_user_id UUID NOT NULL REFERENCES users(id),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (low_user_id, high_user_id)
);

CREATE TABLE user_blocks (
    blocker_user_id UUID NOT NULL REFERENCES users(id),
    blocked_user_id UUID NOT NULL REFERENCES users(id),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (blocker_user_id, blocked_user_id),
    CHECK (blocker_user_id <> blocked_user_id)
);
