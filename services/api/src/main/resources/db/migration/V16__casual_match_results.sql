CREATE TABLE casual_match_results (
    id UUID PRIMARY KEY,
    match_id UUID NOT NULL UNIQUE REFERENCES matches(id) ON DELETE CASCADE,
    submitted_by UUID NOT NULL REFERENCES users(id),
    result_text VARCHAR(500) NOT NULL,
    submitted_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT casual_match_results_text_nonblank CHECK (LENGTH(TRIM(result_text)) > 0)
);
