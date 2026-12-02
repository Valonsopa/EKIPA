-- Venue directory (T02). Rows are managed by operators; pilot venues are seeded only by the
-- dev profile (db/dev-seed), never by a production migration.
CREATE TABLE venues (
    id UUID PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    city VARCHAR(120) NOT NULL,
    address VARCHAR(255) NOT NULL,
    latitude NUMERIC(9, 6),
    longitude NUMERIC(9, 6),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK ((latitude IS NULL) = (longitude IS NULL)),
    CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
    CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180)
);

CREATE INDEX venues_city_idx ON venues(city);

CREATE TABLE venue_activities (
    venue_id UUID NOT NULL REFERENCES venues(id) ON DELETE CASCADE,
    activity_slug VARCHAR(80) NOT NULL REFERENCES activities(slug),
    PRIMARY KEY (venue_id, activity_slug)
);

CREATE INDEX venue_activities_activity_idx ON venue_activities(activity_slug, venue_id);
