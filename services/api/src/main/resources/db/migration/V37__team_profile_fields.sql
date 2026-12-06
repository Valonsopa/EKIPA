-- T21: richer team profile. Both columns are optional and have safe defaults, so existing teams are unchanged.
ALTER TABLE official_teams ADD COLUMN city_id VARCHAR(40) REFERENCES cities(id);
ALTER TABLE official_teams ADD COLUMN recruiting BOOLEAN NOT NULL DEFAULT FALSE;
