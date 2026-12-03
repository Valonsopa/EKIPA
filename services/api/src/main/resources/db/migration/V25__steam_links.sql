-- T05 / AC-21: Steam accounts linked through Steam's official OpenID 2.0 sign-in.
-- One Steam account per user (primary key) and one user per Steam account (unique steam_id).
CREATE TABLE steam_accounts (
    user_id UUID PRIMARY KEY REFERENCES users(id),
    steam_id VARCHAR(17) NOT NULL,
    linked_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT steam_accounts_steam_id_key UNIQUE (steam_id)
);

-- A started link: the random state travels inside the signed openid.return_to. Only its SHA-256 hash is
-- stored, and it can be used once.
CREATE TABLE steam_link_attempts (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id),
    state_hash CHAR(64) NOT NULL,
    app_redirect_uri VARCHAR(300) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    used_at TIMESTAMP WITH TIME ZONE,
    CONSTRAINT steam_link_attempts_state_hash_key UNIQUE (state_hash)
);

CREATE INDEX steam_link_attempts_user_id_idx ON steam_link_attempts(user_id);

-- openid.response_nonce values Steam already vouched for, so a signed response cannot be replayed.
CREATE TABLE steam_openid_nonces (
    nonce VARCHAR(255) PRIMARY KEY,
    seen_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX steam_openid_nonces_seen_at_idx ON steam_openid_nonces(seen_at);
