package app.ekipa.api.tournament;

import jakarta.validation.constraints.Size;

public record DisputeRejectRequest(@Size(max = 500) String note) {
}
