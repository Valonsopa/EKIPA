-- T12: richer player profile. Lists are stored as comma-separated codes validated in the service.
CREATE TABLE player_profile_details (
    user_id UUID PRIMARY KEY REFERENCES users (id),
    languages VARCHAR(80) NOT NULL DEFAULT '',
    interests VARCHAR(400) NOT NULL DEFAULT '',
    training_frequency VARCHAR(20),
    play_frequency VARCHAR(20),
    play_style VARCHAR(20),
    preferred_days VARCHAR(40) NOT NULL DEFAULT '',
    preferred_times VARCHAR(60) NOT NULL DEFAULT '',
    privacy_languages VARCHAR(10) NOT NULL DEFAULT 'PUBLIC',
    privacy_interests VARCHAR(10) NOT NULL DEFAULT 'PUBLIC',
    privacy_frequency VARCHAR(10) NOT NULL DEFAULT 'FRIENDS',
    privacy_play_style VARCHAR(10) NOT NULL DEFAULT 'PUBLIC',
    privacy_schedule VARCHAR(10) NOT NULL DEFAULT 'FRIENDS',
    privacy_preferences VARCHAR(10) NOT NULL DEFAULT 'PUBLIC',
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE TABLE player_activity_preferences (
    user_id UUID NOT NULL REFERENCES users (id),
    activity_slug VARCHAR(80) NOT NULL REFERENCES activities (slug),
    skill_level VARCHAR(20),
    experience_years INTEGER,
    positions VARCHAR(200) NOT NULL DEFAULT '',
    PRIMARY KEY (user_id, activity_slug),
    CONSTRAINT ck_pref_experience CHECK (experience_years IS NULL OR (experience_years >= 0 AND experience_years <= 60))
);
