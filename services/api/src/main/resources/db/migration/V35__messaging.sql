-- T18: conversations and messages. Who may read or write is NOT stored here: it is derived at request time from
-- friendships, match participation and team membership, so leaving, unfriending or blocking closes access at once.
CREATE TABLE conversations (
    id UUID PRIMARY KEY,
    kind VARCHAR(10) NOT NULL CHECK (kind IN ('DIRECT', 'MATCH', 'TEAM')),
    direct_low UUID REFERENCES users (id),
    direct_high UUID REFERENCES users (id),
    match_id UUID REFERENCES matches (id) ON DELETE CASCADE,
    team_id UUID REFERENCES official_teams (id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT uq_conversation_direct UNIQUE (direct_low, direct_high),
    CONSTRAINT uq_conversation_match UNIQUE (match_id),
    CONSTRAINT uq_conversation_team UNIQUE (team_id),
    CONSTRAINT ck_conversation_shape CHECK (
        (kind = 'DIRECT' AND direct_low IS NOT NULL AND direct_high IS NOT NULL AND direct_low <> direct_high AND match_id IS NULL AND team_id IS NULL)
        OR (kind = 'MATCH' AND match_id IS NOT NULL AND direct_low IS NULL AND team_id IS NULL)
        OR (kind = 'TEAM' AND team_id IS NOT NULL AND direct_low IS NULL AND match_id IS NULL))
);

CREATE TABLE messages (
    id UUID PRIMARY KEY,
    conversation_id UUID NOT NULL REFERENCES conversations (id) ON DELETE CASCADE,
    sender_id UUID NOT NULL REFERENCES users (id),
    body VARCHAR(2000) NOT NULL,
    client_id VARCHAR(64) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT uq_message_client UNIQUE (conversation_id, sender_id, client_id)
);
CREATE INDEX messages_conversation_time_idx ON messages (conversation_id, created_at);

CREATE TABLE conversation_state (
    conversation_id UUID NOT NULL REFERENCES conversations (id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users (id),
    last_read_at TIMESTAMP WITH TIME ZONE,
    muted BOOLEAN NOT NULL DEFAULT FALSE,
    PRIMARY KEY (conversation_id, user_id)
);
