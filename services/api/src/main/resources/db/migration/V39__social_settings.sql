-- T16: a player can close their profile to new friend requests. Existing players stay open.
ALTER TABLE player_profiles ADD COLUMN friend_requests_open BOOLEAN NOT NULL DEFAULT TRUE;
