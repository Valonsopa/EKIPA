package app.ekipa.api.account;

import java.time.Instant;

/** The state of the caller's deletion request; {@code scheduledFor} is when the grace period ends. */
public record AccountDeletionResponse(
        AccountDeletionStatus status,
        Instant requestedAt,
        Instant scheduledFor,
        Instant cancelledAt) {
}
