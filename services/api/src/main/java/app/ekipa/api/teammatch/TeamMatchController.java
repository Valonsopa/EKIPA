package app.ekipa.api.teammatch;

import app.ekipa.api.profile.UserRateLimitService;
import app.ekipa.api.security.AuthPrincipal;
import jakarta.validation.Valid;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/v1/team-matches")
public class TeamMatchController {
    private final TeamMatchService matchService;
    private final TeamMatchCheckInService checkInService;
    private final NoShowReportService noShowReportService;
    private final UserRateLimitService rateLimitService;

    public TeamMatchController(
            TeamMatchService matchService,
            TeamMatchCheckInService checkInService,
            NoShowReportService noShowReportService,
            UserRateLimitService rateLimitService) {
        this.matchService = matchService;
        this.checkInService = checkInService;
        this.noShowReportService = noShowReportService;
        this.rateLimitService = rateLimitService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public TeamMatchResponse challenge(
            @AuthenticationPrincipal AuthPrincipal principal,
            @Valid @RequestBody TeamMatchCreateRequest request) {
        rateLimitService.consume(principal.userId(), "team-match-challenge", 20, Duration.ofHours(1));
        return matchService.challenge(principal.userId(), request);
    }

    @GetMapping
    public List<TeamMatchResponse> list(@AuthenticationPrincipal AuthPrincipal principal) {
        rateLimitService.consume(principal.userId(), "team-match-list", 60, Duration.ofMinutes(1));
        return matchService.list(principal.userId());
    }

    @GetMapping("/{id}")
    public TeamMatchResponse get(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID id) {
        return matchService.get(principal.userId(), id);
    }

    @PostMapping("/{id}/accept")
    public TeamMatchResponse accept(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID id) {
        return matchService.accept(principal.userId(), id);
    }

    @PostMapping("/{id}/decline")
    public TeamMatchResponse decline(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID id) {
        return matchService.decline(principal.userId(), id);
    }

    @PostMapping("/{id}/cancel")
    public TeamMatchResponse cancel(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID id) {
        return matchService.cancel(principal.userId(), id);
    }

    @PutMapping("/{id}/referee")
    public TeamMatchResponse assignReferee(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id,
            @Valid @RequestBody TeamMatchRefereeRequest request) {
        return matchService.assignReferee(principal.userId(), id, request.userId());
    }

    @PostMapping("/{id}/check-in-token")
    @ResponseStatus(HttpStatus.CREATED)
    public CheckInTokenResponse issueCheckInToken(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id) {
        rateLimitService.consume(principal.userId(), "team-match-check-in-token", 30, Duration.ofMinutes(10));
        return checkInService.issueToken(principal.userId(), id);
    }

    @PostMapping("/{id}/check-in/qr")
    public TeamMatchRosterEntry checkInWithQr(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id,
            @Valid @RequestBody QrCheckInRequest request) {
        rateLimitService.consume(principal.userId(), "team-match-check-in-scan", 120, Duration.ofMinutes(10));
        return checkInService.checkInWithQr(principal.userId(), id, request.token());
    }

    @PostMapping("/{id}/roster/{userId}/check-in")
    public TeamMatchRosterEntry refereeCheckIn(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id,
            @PathVariable UUID userId) {
        return checkInService.refereeCheckIn(principal.userId(), id, userId);
    }

    @PostMapping("/{id}/no-show-reports")
    @ResponseStatus(HttpStatus.CREATED)
    public NoShowReportResponse reportNoShow(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id,
            @Valid @RequestBody NoShowReportRequest request) {
        rateLimitService.consume(principal.userId(), "team-match-no-show", 30, Duration.ofHours(1));
        return noShowReportService.report(principal.userId(), id, request);
    }
}
