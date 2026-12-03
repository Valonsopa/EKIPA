package app.ekipa.api.tournament;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/** The dispute state machine: OPEN -> UNDER_REVIEW -> RESOLVED | REJECTED, nothing else (AC-15). */
class DisputeStatusTest {
    @ParameterizedTest(name = "{0} -> {1}: {2}")
    @CsvSource({
            "OPEN, UNDER_REVIEW, true",
            "OPEN, RESOLVED, false",
            "OPEN, REJECTED, false",
            "OPEN, OPEN, false",
            "UNDER_REVIEW, RESOLVED, true",
            "UNDER_REVIEW, REJECTED, true",
            "UNDER_REVIEW, OPEN, false",
            "UNDER_REVIEW, UNDER_REVIEW, false",
            "RESOLVED, OPEN, false",
            "RESOLVED, UNDER_REVIEW, false",
            "RESOLVED, REJECTED, false",
            "REJECTED, OPEN, false",
            "REJECTED, UNDER_REVIEW, false",
            "REJECTED, RESOLVED, false"
    })
    void onlyTheDocumentedTransitionsAreAllowed(DisputeStatus from, DisputeStatus to, boolean allowed) {
        assertThat(from.canMoveTo(to)).isEqualTo(allowed);
    }

    @ParameterizedTest(name = "{0} freezes the result: {1}")
    @CsvSource({"OPEN, true", "UNDER_REVIEW, true", "RESOLVED, false", "REJECTED, false"})
    void openDisputesFreezeTheResult(DisputeStatus status, boolean frozen) {
        assertThat(status.freezesResult()).isEqualTo(frozen);
    }
}
