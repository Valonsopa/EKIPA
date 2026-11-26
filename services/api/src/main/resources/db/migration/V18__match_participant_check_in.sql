ALTER TABLE match_participants
    ADD COLUMN checked_in_at TIMESTAMP WITH TIME ZONE;

ALTER TABLE match_participants
    ADD COLUMN checked_in_by UUID;

ALTER TABLE match_participants
    ADD CONSTRAINT match_participants_checked_in_by_fk
        FOREIGN KEY (checked_in_by) REFERENCES users(id);

ALTER TABLE match_participants
    ADD CONSTRAINT match_participants_check_in_actor_state
        CHECK ((checked_in_at IS NULL) = (checked_in_by IS NULL));
