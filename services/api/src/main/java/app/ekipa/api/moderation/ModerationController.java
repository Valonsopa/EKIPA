package app.ekipa.api.moderation;

import app.ekipa.api.moderation.ModerationModels.ActionResponse;
import app.ekipa.api.moderation.ModerationModels.AppealDecisionRequest;
import app.ekipa.api.moderation.ModerationModels.AppealResponse;
import app.ekipa.api.moderation.ModerationModels.AppealStatus;
import app.ekipa.api.moderation.ModerationModels.DecisionRequest;
import app.ekipa.api.moderation.ModerationModels.QueueReportResponse;
import app.ekipa.api.moderation.ModerationModels.ReportStatus;
import app.ekipa.api.security.AuthPrincipal;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** The moderation queue. Every method checks the MODERATOR or SUPER_ADMIN role in the service (AC-19). */
@RestController
@RequestMapping("/v1/moderation")
public class ModerationController {
    private final ModerationService moderationService;

    public ModerationController(ModerationService moderationService) {
        this.moderationService = moderationService;
    }

    @GetMapping("/reports")
    public List<QueueReportResponse> queue(
            @AuthenticationPrincipal AuthPrincipal principal,
            @RequestParam(value = "status", required = false) ReportStatus status) {
        return moderationService.queue(principal.userId(), status);
    }

    @GetMapping("/reports/{id}")
    public QueueReportResponse report(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID id) {
        return moderationService.queueReport(principal.userId(), id);
    }

    @PostMapping("/reports/{id}/review")
    public QueueReportResponse startReview(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id) {
        return moderationService.startReview(principal.userId(), id);
    }

    @PostMapping("/reports/{id}/actions")
    public ActionResponse decide(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id,
            @Valid @RequestBody DecisionRequest request) {
        return moderationService.decide(principal.userId(), id, request);
    }

    @GetMapping("/appeals")
    public List<AppealResponse> appeals(
            @AuthenticationPrincipal AuthPrincipal principal,
            @RequestParam(value = "status", required = false) AppealStatus status) {
        return moderationService.appeals(principal.userId(), status);
    }

    @PostMapping("/appeals/{id}/decision")
    public AppealResponse decideAppeal(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id,
            @Valid @RequestBody AppealDecisionRequest request) {
        return moderationService.decideAppeal(principal.userId(), id, request);
    }
}
