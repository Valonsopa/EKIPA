-- Team-vs-team matches between two official teams (T03, AC-18).
-- A captain or owner of the home team challenges the away team; the away team accepts or declines.
-- Accepting locks the roster: the members of both teams at that moment are copied into
-- team_match_roster, and only those players can check in or be reported as a no-show.
CREATE TABLE team_matches (
    id UUID PRIMARY KEY,
    activity_slug VARCHAR(80) NOT NULL REFERENCES activities(slug),
    home_team_id UUID NOT NULL REFERENCES official_teams(id),
    away_team_id UUID NOT NULL REFERENCES official_teams(id),
    challenged_by_user_id UUID NOT NULL REFERENCES users(id),
    responded_by_user_id UUID REFERENCES users(id),
    referee_user_id UUID REFERENCES users(id),
    start_at TIMESTAMP WITH TIME ZONE NOT NULL,
    end_at TIMESTAMP WITH TIME ZONE NOT NULL,
    location VARCHAR(160),
    message VARCHAR(280),
    status VARCHAR(16) NOT NULL CHECK (status IN ('PROPOSED', 'CONFIRMED', 'DECLINED', 'CANCELLED')),
    roster_locked_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT team_matches_distinct_teams CHECK (home_team_id <> away_team_id),
    CONSTRAINT team_matches_valid_window CHECK (end_at > start_at),
    CONSTRAINT team_matches_confirmed_has_lock CHECK (status <> 'CONFIRMED' OR roster_locked_at IS NOT NULL)
);

CREATE INDEX team_matches_home_idx ON team_matches(home_team_id, status, start_at);
CREATE INDEX team_matches_away_idx ON team_matches(away_team_id, status, start_at);
CREATE INDEX team_matches_referee_idx ON team_matches(referee_user_id, start_at);

CREATE TABLE team_match_roster (
    team_match_id UUID NOT NULL REFERENCES team_matches(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id),
    team_id UUID NOT NULL REFERENCES official_teams(id),
    checked_in_at TIMESTAMP WITH TIME ZONE,
    checked_in_by UUID REFERENCES users(id),
    check_in_method VARCHAR(16) CHECK (check_in_method IN ('QR', 'REFEREE')),
    PRIMARY KEY (team_match_id, user_id),
    CONSTRAINT team_match_roster_check_in_actor CHECK ((checked_in_at IS NULL) = (checked_in_by IS NULL)),
    CONSTRAINT team_match_roster_check_in_method CHECK ((checked_in_at IS NULL) = (check_in_method IS NULL))
);

CREATE INDEX team_match_roster_user_idx ON team_match_roster(user_id, team_match_id);
CREATE INDEX team_match_roster_team_idx ON team_match_roster(team_id, team_match_id);

-- One row per issued QR check-in token. The token itself is HMAC-signed and carries the match,
-- the player, this id (the nonce) and the expiry; the row makes every token usable only once.
CREATE TABLE team_match_check_in_tokens (
    id UUID PRIMARY KEY,
    team_match_id UUID NOT NULL REFERENCES team_matches(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id),
    issued_at TIMESTAMP WITH TIME ZONE NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    used_at TIMESTAMP WITH TIME ZONE,
    used_by UUID REFERENCES users(id),
    CONSTRAINT team_match_check_in_tokens_use CHECK ((used_at IS NULL) = (used_by IS NULL))
);

CREATE INDEX team_match_check_in_tokens_player_idx
    ON team_match_check_in_tokens(team_match_id, user_id, issued_at);

-- No-show reports (AC-18). Only the referee, a team owner/captain or a rostered player of the
-- match can report, and only a rostered player who did not check in can be reported.
-- Reports wait for review; they never sanction anyone automatically.
CREATE TABLE team_match_no_show_reports (
    id UUID PRIMARY KEY,
    team_match_id UUID NOT NULL REFERENCES team_matches(id) ON DELETE CASCADE,
    reporter_user_id UUID NOT NULL REFERENCES users(id),
    reported_user_id UUID NOT NULL REFERENCES users(id),
    reporter_role VARCHAR(16) NOT NULL CHECK (reporter_role IN ('REFEREE', 'ORGANIZER', 'PARTICIPANT')),
    note VARCHAR(500),
    status VARCHAR(16) NOT NULL CHECK (status IN ('PENDING_REVIEW')),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT team_match_no_show_reports_once UNIQUE (team_match_id, reporter_user_id, reported_user_id),
    CONSTRAINT team_match_no_show_reports_not_self CHECK (reporter_user_id <> reported_user_id)
);

CREATE INDEX team_match_no_show_reports_reported_idx
    ON team_match_no_show_reports(reported_user_id, created_at);
