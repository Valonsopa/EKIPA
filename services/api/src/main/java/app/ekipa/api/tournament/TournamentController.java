package app.ekipa.api.tournament;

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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/v1/tournaments")
public class TournamentController {
    private final TournamentService tournamentService;
    private final FixtureResultService resultService;
    private final UserRateLimitService rateLimitService;

    public TournamentController(
            TournamentService tournamentService,
            FixtureResultService resultService,
            UserRateLimitService rateLimitService) {
        this.tournamentService = tournamentService;
        this.resultService = resultService;
        this.rateLimitService = rateLimitService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public TournamentResponse create(
            @AuthenticationPrincipal AuthPrincipal principal,
            @Valid @RequestBody TournamentCreateRequest request) {
        rateLimitService.consume(principal.userId(), "tournament-create", 10, Duration.ofDays(1));
        return tournamentService.create(principal.userId(), request);
    }

    @GetMapping
    public List<TournamentSummaryResponse> list(
            @AuthenticationPrincipal AuthPrincipal principal,
            @RequestParam(required = false) String activitySlug) {
        rateLimitService.consume(principal.userId(), "tournament-list", 60, Duration.ofMinutes(1));
        return tournamentService.list(principal.userId(), activitySlug);
    }

    @GetMapping("/{id}")
    public TournamentResponse get(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID id) {
        return tournamentService.get(principal.userId(), id);
    }

    @PostMapping("/{id}/teams")
    public TournamentResponse register(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id,
            @Valid @RequestBody TournamentTeamRequest request) {
        return tournamentService.register(principal.userId(), id, request.teamId());
    }

    @PostMapping("/{id}/start")
    public TournamentResponse start(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID id) {
        return tournamentService.start(principal.userId(), id);
    }

    @PutMapping("/{id}/fixtures/{fixtureId}/referee")
    public FixtureResponse assignReferee(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id,
            @PathVariable UUID fixtureId,
            @Valid @RequestBody FixtureRefereeRequest request) {
        return tournamentService.assignReferee(principal.userId(), id, fixtureId, request.userId());
    }

    @PostMapping("/{id}/fixtures/{fixtureId}/result")
    public FixtureResponse submitResult(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id,
            @PathVariable UUID fixtureId,
            @Valid @RequestBody FixtureScoreRequest request) {
        rateLimitService.consume(principal.userId(), "fixture-result", 60, Duration.ofMinutes(10));
        return resultService.submit(principal.userId(), id, fixtureId, request.homeScore(), request.awayScore());
    }

    @PostMapping("/{id}/fixtures/{fixtureId}/result/confirm")
    public FixtureResponse confirmResult(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id,
            @PathVariable UUID fixtureId) {
        return resultService.confirm(principal.userId(), id, fixtureId);
    }

    @PostMapping("/{id}/fixtures/{fixtureId}/result/dispute")
    @ResponseStatus(HttpStatus.CREATED)
    public FixtureResponse disputeResult(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id,
            @PathVariable UUID fixtureId,
            @Valid @RequestBody DisputeOpenRequest request) {
        rateLimitService.consume(principal.userId(), "fixture-dispute", 20, Duration.ofHours(1));
        return resultService.dispute(principal.userId(), id, fixtureId, request.reason());
    }

    @PostMapping("/{id}/fixtures/{fixtureId}/result/dispute/review")
    public FixtureResponse reviewDispute(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id,
            @PathVariable UUID fixtureId) {
        return resultService.startReview(principal.userId(), id, fixtureId);
    }

    @PostMapping("/{id}/fixtures/{fixtureId}/result/dispute/resolve")
    public FixtureResponse resolveDispute(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id,
            @PathVariable UUID fixtureId,
            @Valid @RequestBody DisputeResolveRequest request) {
        return resultService.resolve(principal.userId(), id, fixtureId, request.homeScore(), request.awayScore(),
                request.note());
    }

    @PostMapping("/{id}/fixtures/{fixtureId}/result/dispute/reject")
    public FixtureResponse rejectDispute(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id,
            @PathVariable UUID fixtureId,
            @Valid @RequestBody(required = false) DisputeRejectRequest request) {
        return resultService.reject(principal.userId(), id, fixtureId, request == null ? null : request.note());
    }
}
