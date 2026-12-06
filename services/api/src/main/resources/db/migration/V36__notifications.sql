-- T20: in-app notification centre, device tokens for push and per-category preferences with quiet hours.
CREATE TABLE notifications (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users (id),
    kind VARCHAR(30) NOT NULL,
    category VARCHAR(12) NOT NULL CHECK (category IN ('MESSAGES', 'SOCIAL', 'MATCHES')),
    actor_name VARCHAR(80),
    deep_link VARCHAR(120) NOT NULL,
    dedupe_key VARCHAR(80),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    read_at TIMESTAMP WITH TIME ZONE
);
CREATE INDEX notifications_user_time_idx ON notifications (user_id, created_at);

CREATE TABLE notification_preferences (
    user_id UUID PRIMARY KEY REFERENCES users (id),
    messages BOOLEAN NOT NULL DEFAULT TRUE,
    social BOOLEAN NOT NULL DEFAULT TRUE,
    matches BOOLEAN NOT NULL DEFAULT TRUE,
    quiet_start_hour SMALLINT,
    quiet_end_hour SMALLINT,
    CONSTRAINT ck_quiet_hours CHECK (
        (quiet_start_hour IS NULL AND quiet_end_hour IS NULL)
        OR (quiet_start_hour BETWEEN 0 AND 23 AND quiet_end_hour BETWEEN 0 AND 23))
);

CREATE TABLE device_tokens (
    token VARCHAR(255) PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users (id),
    platform VARCHAR(10) NOT NULL CHECK (platform IN ('ios', 'android')),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);
CREATE INDEX device_tokens_user_idx ON device_tokens (user_id);
