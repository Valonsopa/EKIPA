-- T08: shared counters for the sign-in and one-time-code rate limits (see AuthRateLimiter).
-- key_hash is SHA-256 of the rule and the key (client address, email or phone), never the key itself.
CREATE TABLE auth_rate_limits (
    rule VARCHAR(40) NOT NULL,
    key_hash VARCHAR(64) NOT NULL,
    window_start TIMESTAMP WITH TIME ZONE NOT NULL,
    request_count INTEGER NOT NULL CHECK (request_count > 0),
    PRIMARY KEY (rule, key_hash, window_start)
);

CREATE INDEX auth_rate_limits_window_start_idx ON auth_rate_limits (window_start);
