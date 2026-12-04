-- Launch polish (contract section 3): a casual match says where it is played and in which format.
-- All columns are optional, so existing matches stay valid. The format shape (e.g. 5v5) is validated by the API.
ALTER TABLE matches ADD COLUMN city VARCHAR(60);
ALTER TABLE matches ADD COLUMN place VARCHAR(120);
ALTER TABLE matches ADD COLUMN venue_id UUID REFERENCES venues(id) ON DELETE SET NULL;
ALTER TABLE matches ADD COLUMN format VARCHAR(5);

CREATE INDEX matches_start_idx ON matches(start_at);
CREATE INDEX matches_venue_idx ON matches(venue_id);
