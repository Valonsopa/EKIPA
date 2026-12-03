package app.ekipa.api.moderation;

import app.ekipa.api.moderation.ModerationModels.AppealCreateRequest;
import app.ekipa.api.moderation.ModerationModels.MyAppealResponse;
import app.ekipa.api.moderation.ModerationModels.MyModerationResponse;
import app.ekipa.api.moderation.ModerationModels.ReportCreateRequest;
import app.ekipa.api.moderation.ModerationModels.ReportResponse;
import app.ekipa.api.security.AuthPrincipal;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** What every signed-in user can do: report, see their own reports and decisions, and appeal (AC-19). */
@RestController
public class ReportController {
    private final ModerationService moderationService;

    public ReportController(ModerationService moderationService) {
        this.moderationService = moderationService;
    }

    @PostMapping("/v1/reports")
    @ResponseStatus(HttpStatus.CREATED)
    public ReportResponse report(
            @AuthenticationPrincipal AuthPrincipal principal,
            @Valid @RequestBody ReportCreateRequest request) {
        return moderationService.report(principal.userId(), request);
    }

    @GetMapping("/v1/me/moderation")
    public MyModerationResponse mine(@AuthenticationPrincipal AuthPrincipal principal) {
        return moderationService.mine(principal.userId());
    }

    @PostMapping("/v1/me/moderation/decisions/{actionId}/appeal")
    @ResponseStatus(HttpStatus.CREATED)
    public MyAppealResponse appeal(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID actionId,
            @Valid @RequestBody AppealCreateRequest request) {
        return moderationService.appeal(principal.userId(), actionId, request);
    }
}
