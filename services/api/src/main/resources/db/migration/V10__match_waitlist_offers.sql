ALTER TABLE match_waitlist ADD COLUMN offered_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE match_waitlist ADD COLUMN offer_expires_at TIMESTAMP WITH TIME ZONE;

CREATE INDEX match_waitlist_offer_expiry_idx ON match_waitlist(offer_expires_at, match_id);
