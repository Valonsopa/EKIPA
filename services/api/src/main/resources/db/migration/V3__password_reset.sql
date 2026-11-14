ALTER TABLE users
    ADD COLUMN password_reset_code_hash CHAR(64);

ALTER TABLE users
    ADD COLUMN password_reset_expires_at TIMESTAMP WITH TIME ZONE;

ALTER TABLE users
    ADD COLUMN password_reset_attempts INTEGER NOT NULL DEFAULT 0;

ALTER TABLE users
    ADD COLUMN password_reset_requested_at TIMESTAMP WITH TIME ZONE;
