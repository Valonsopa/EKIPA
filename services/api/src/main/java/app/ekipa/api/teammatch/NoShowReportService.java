package app.ekipa.api.teammatch;

import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/**
 * No-show reports for team matches (AC-18). Only people who take part in the match can report: the assigned
 * referee, an owner or captain of either team, or a player on the locked roster. Anyone else is rejected.
 * The reported player must be on the roster and must not have checked in. A report waits for review and
 * never sanctions anyone by itself.
 */
@Service
public class NoShowReportService {
    private final JdbcTemplate jdbcTemplate;
    private final TeamMatchQueries queries;
    private final Clock clock;
    private final Duration reportWindowAfterEnd;

    public NoShowReportService(
            JdbcTemplate jdbcTemplate,
            TeamMatchQueries queries,
            Clock clock,
            @Value("${app.team-match.no-show-report-window:PT48H}") Duration reportWindowAfterEnd) {
        this.jdbcTemplate = jdbcTemplate;
        this.queries = queries;
        this.clock = clock;
        this.reportWindowAfterEnd = reportWindowAfterEnd;
    }

    @Transactional
    public NoShowReportResponse report(UUID reporterId, UUID matchId, NoShowReportRequest request) {
        TeamMatchState match = queries.find(matchId, true).orElseThrow(TeamMatchService::notFound);
        if (!queries.canView(match, reporterId)) {
            throw TeamMatchService.notFound();
        }
        String role = reporterRole(match, reporterId);
        if (role == null) {
            throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.NOT_MATCH_PARTICIPANT);
        }
        Instant now = clock.instant();
        if (match.status() != TeamMatchStatus.CONFIRMED
                || now.isBefore(match.startAt())
                || now.isAfter(match.endAt().plus(reportWindowAfterEnd))) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.NO_SHOW_REPORT_WINDOW_CLOSED);
        }
        UUID reportedId = request.userId();
        if (reportedId.equals(reporterId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cannot report yourself");
        }
        Boolean checkedIn = jdbcTemplate.query("""
                SELECT checked_in_at IS NOT NULL FROM team_match_roster WHERE team_match_id = ? AND user_id = ?
                """, rs -> rs.next() ? rs.getBoolean(1) : null, matchId, reportedId);
        if (checkedIn == null) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.NOT_ON_ROSTER);
        }
        if (checkedIn) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.NO_SHOW_PLAYER_CHECKED_IN);
        }
        UUID id = UUID.randomUUID();
        String note = request.note() == null || request.note().isBlank() ? null : request.note().trim();
        try {
            jdbcTemplate.update("""
                    INSERT INTO team_match_no_show_reports
                        (id, team_match_id, reporter_user_id, reported_user_id, reporter_role, note, status, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, 'PENDING_REVIEW', ?)
                    """, id, matchId, reporterId, reportedId, role, note, Timestamp.from(now));
        } catch (DuplicateKeyException duplicate) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.NO_SHOW_ALREADY_REPORTED);
        }
        return new NoShowReportResponse(id, matchId, reporterId, reportedId, role, note, "PENDING_REVIEW", now);
    }

    private String reporterRole(TeamMatchState match, UUID userId) {
        if (userId.equals(match.refereeUserId())) {
            return "REFEREE";
        }
        if (queries.isManager(match.homeTeamId(), userId) || queries.isManager(match.awayTeamId(), userId)) {
            return "ORGANIZER";
        }
        if (queries.onRoster(match.id(), userId)) {
            return "PARTICIPANT";
        }
        return null;
    }
}
