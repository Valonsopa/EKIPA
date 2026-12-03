package app.ekipa.api.tournament;

import java.util.Set;

/**
 * The dispute state machine (AC-15): {@code OPEN -> UNDER_REVIEW -> RESOLVED | REJECTED}. RESOLVED sets the final
 * score and verifies the result, so only then do ratings change. REJECTED dismisses the dispute and the result goes
 * back to waiting for the referee's or organiser's confirmation.
 */
public enum DisputeStatus {
    OPEN,
    UNDER_REVIEW,
    RESOLVED,
    REJECTED;

    public boolean canMoveTo(DisputeStatus next) {
        return switch (this) {
            case OPEN -> next == UNDER_REVIEW;
            case UNDER_REVIEW -> Set.of(RESOLVED, REJECTED).contains(next);
            case RESOLVED, REJECTED -> false;
        };
    }

    /** While a dispute is open or under review the result is frozen: it cannot be confirmed. */
    public boolean freezesResult() {
        return this == OPEN || this == UNDER_REVIEW;
    }
}
