package app.ekipa.api.teammatch;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.UUID;

public record NoShowReportRequest(@NotNull UUID userId, @Size(max = 500) String note) {
}
