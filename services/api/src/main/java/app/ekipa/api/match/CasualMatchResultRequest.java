package app.ekipa.api.match;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CasualMatchResultRequest(
        @NotBlank @Size(max = 500) String resultText) {}
