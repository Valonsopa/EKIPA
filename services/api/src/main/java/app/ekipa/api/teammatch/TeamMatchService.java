package app.ekipa.api.teammatch;

import app.ekipa.api.block.BlockService;
import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Team-vs-team matches: challenge, accept (which locks both rosters), decline, cancel and referee
 * assignment. Every change locks the match row; accepting also locks both team rows in a fixed order.
 */
@Service
public class TeamMatchService {
    /** PROPOSED: the longest a team match may last. */
    static final Duration MAX_DURATION = Duration.ofHours(12);

    private final JdbcTemplate jdbcTemplate;
    private final TeamMatchQueries queries;
    private final BlockService blockService;
    private final Clock clock;
    private final Duration checkInOpensBefore;

    public TeamMatchService(
            JdbcTemplate jdbcTemplate,
            TeamMatchQueries queries,
            BlockService blockService,
            Clock clock,
            @Value("${app.team-match.check-in-opens-before:PT60M}") Duration checkInOpensBefore) {
        this.jdbcTemplate = jdbcTemplate;
        this.queries = queries;
        this.blockService = blockService;
        this.clock = clock;
        this.checkInOpensBefore = checkInOpensBefore;
    }

    @Transactional
    public TeamMatchResponse challenge(UUID userId, TeamMatchCreateRequest request) {
        Instant now = clock.instant();
        Instant startAt = request.startAt().truncatedTo(ChronoUnit.MICROS);
        Instant endAt = request.endAt().truncatedTo(ChronoUnit.MICROS);
        if (!startAt.isAfter(now) || !endAt.isAfter(startAt)
                || Duration.between(startAt, endAt).compareTo(MAX_DURATION) > 0) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.UNPROCESSABLE, "Match time window is invalid");
        }
        if (request.homeTeamId().equals(request.awayTeamId())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.BAD_REQUEST, "A team cannot challenge itself");
        }
        TeamRow home = activeTeam(request.homeTeamId());
        TeamRow away = activeTeam(request.awayTeamId());
        if (!queries.isManager(home.id(), userId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.FORBIDDEN, "Only team owners and captains can challenge");
        }
        if (blockService.isBlocked(userId, away.ownerId()) || blockService.isBlocked(home.ownerId(), away.ownerId())) {
            throw new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, "Official team not found");
        }
        if (!home.activitySlug().equals(away.activitySlug())) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.UNPROCESSABLE, "Teams play different activities");
        }
        UUID id = UUID.randomUUID();
        jdbcTemplate.update("""
                INSERT INTO team_matches
                    (id, activity_slug, home_team_id, away_team_id, challenged_by_user_id,
                     start_at, end_at, location, message, status, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PROPOSED', ?, ?)
                """,
                id, home.activitySlug(), home.id(), away.id(), userId,
                Timestamp.from(startAt), Timestamp.from(endAt),
                trimToNull(request.location()), trimToNull(request.message()),
                Timestamp.from(now), Timestamp.from(now));
        return view(userId, id);
    }

    /** The away team's owner or captain accepts; both rosters are copied and locked in the same transaction. */
    @Transactional
    public TeamMatchResponse accept(UUID userId, UUID matchId) {
        TeamMatchState match = lockVisible(userId, matchId);
        if (!queries.isManager(match.awayTeamId(), userId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.FORBIDDEN, "Only the challenged team can accept");
        }
        if (match.status() != TeamMatchStatus.PROPOSED) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.CONFLICT, "Challenge is no longer open");
        }
        Instant now = clock.instant();
        if (!match.startAt().isAfter(now)) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.CONFLICT, "Challenge start time has passed");
        }
        if (blockService.isBlocked(userId, match.challengedByUserId())
                || blockService.isBlocked(userId, match.homeOwnerId())) {
            throw notFound();
        }
        queries.lockTeams(match.homeTeamId(), match.awayTeamId());
        Integer liveTeams = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM official_teams WHERE id IN (?, ?) AND status IN ('PENDING', 'ACTIVE')
                """, Integer.class, match.homeTeamId(), match.awayTeamId());
        if (liveTeams == null || liveTeams != 2) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.CONFLICT, "A team is archived");
        }
        Integer overlapping = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM team_matches
                WHERE id <> ? AND status = 'CONFIRMED'
                  AND (home_team_id IN (?, ?) OR away_team_id IN (?, ?))
                  AND start_at < ? AND end_at > ?
                """, Integer.class, matchId,
                match.homeTeamId(), match.awayTeamId(), match.homeTeamId(), match.awayTeamId(),
                Timestamp.from(match.endAt()), Timestamp.from(match.startAt()));
        if (overlapping != null && overlapping > 0) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.TEAM_MATCH_TIME_CONFLICT);
        }
        if (match.refereeUserId() != null
                && (queries.isMember(match.homeTeamId(), match.refereeUserId())
                    || queries.isMember(match.awayTeamId(), match.refereeUserId()))) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.REFEREE_CONFLICT);
        }
        jdbcTemplate.update("""
                INSERT INTO team_match_roster (team_match_id, user_id, team_id)
                SELECT ?, user_id, team_id FROM official_team_memberships WHERE team_id IN (?, ?)
                """, matchId, match.homeTeamId(), match.awayTeamId());
        jdbcTemplate.update("""
                UPDATE team_matches
                SET status = 'CONFIRMED', roster_locked_at = ?, responded_by_user_id = ?, updated_at = ?
                WHERE id = ? AND status = 'PROPOSED'
                """, Timestamp.from(now), userId, Timestamp.from(now), matchId);
        return view(userId, matchId);
    }

    @Transactional
    public TeamMatchResponse decline(UUID userId, UUID matchId) {
        TeamMatchState match = lockVisible(userId, matchId);
        if (!queries.isManager(match.awayTeamId(), userId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.FORBIDDEN, "Only the challenged team can decline");
        }
        if (match.status() != TeamMatchStatus.PROPOSED) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.CONFLICT, "Challenge is no longer open");
        }
        Instant now = clock.instant();
        jdbcTemplate.update("""
                UPDATE team_matches SET status = 'DECLINED', responded_by_user_id = ?, updated_at = ?
                WHERE id = ?
                """, userId, Timestamp.from(now), matchId);
        return view(userId, matchId);
    }

    /** Either team's owner or captain can call off a proposed or confirmed match before it starts. */
    @Transactional
    public TeamMatchResponse cancel(UUID userId, UUID matchId) {
        TeamMatchState match = lockVisible(userId, matchId);
        if (!queries.isManager(match.homeTeamId(), userId) && !queries.isManager(match.awayTeamId(), userId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.FORBIDDEN, "Only team owners and captains can cancel");
        }
        Instant now = clock.instant();
        if ((match.status() != TeamMatchStatus.PROPOSED && match.status() != TeamMatchStatus.CONFIRMED)
                || !match.startAt().isAfter(now)) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.CONFLICT, "Match can no longer be cancelled");
        }
        jdbcTemplate.update("UPDATE team_matches SET status = 'CANCELLED', updated_at = ? WHERE id = ?",
                Timestamp.from(now), matchId);
        return view(userId, matchId);
    }

    /** The home team (the organiser) assigns a referee who plays for neither team. */
    @Transactional
    public TeamMatchResponse assignReferee(UUID userId, UUID matchId, UUID refereeId) {
        TeamMatchState match = lockVisible(userId, matchId);
        if (!queries.isManager(match.homeTeamId(), userId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.FORBIDDEN, "Only the home team can assign the referee");
        }
        Instant now = clock.instant();
        if ((match.status() != TeamMatchStatus.PROPOSED && match.status() != TeamMatchStatus.CONFIRMED)
                || !match.endAt().isAfter(now)) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.CONFLICT, "Match is no longer open");
        }
        Integer verified = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM users WHERE id = ? AND email_verified = TRUE", Integer.class, refereeId);
        if (verified == null || verified == 0
                || blockService.isBlocked(refereeId, userId)
                || blockService.isBlocked(refereeId, match.homeOwnerId())
                || blockService.isBlocked(refereeId, match.awayOwnerId())) {
            throw new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, "User not found");
        }
        if (queries.isMember(match.homeTeamId(), refereeId) || queries.isMember(match.awayTeamId(), refereeId)
                || queries.onRoster(matchId, refereeId)) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.REFEREE_CONFLICT);
        }
        jdbcTemplate.update("UPDATE team_matches SET referee_user_id = ?, updated_at = ? WHERE id = ?",
                refereeId, Timestamp.from(now), matchId);
        return view(userId, matchId);
    }

    @Transactional(readOnly = true)
    public TeamMatchResponse get(UUID userId, UUID matchId) {
        TeamMatchState match = queries.find(matchId, false).orElseThrow(TeamMatchService::notFound);
        if (!queries.canView(match, userId)) {
            throw notFound();
        }
        return view(userId, matchId);
    }

    /** Matches of the viewer's teams, matches they are rostered for, and matches they referee. */
    @Transactional(readOnly = true)
    public List<TeamMatchResponse> list(UUID userId) {
        Instant since = clock.instant().minus(Duration.ofDays(7));
        List<UUID> ids = jdbcTemplate.queryForList("""
                SELECT m.id FROM team_matches m
                WHERE m.end_at > ?
                  AND (m.referee_user_id = ?
                    OR EXISTS (SELECT 1 FROM official_team_memberships tm
                               WHERE tm.user_id = ? AND tm.team_id IN (m.home_team_id, m.away_team_id))
                    OR EXISTS (SELECT 1 FROM team_match_roster r
                               WHERE r.team_match_id = m.id AND r.user_id = ?))
                ORDER BY m.start_at, m.created_at
                LIMIT 50
                """, UUID.class, Timestamp.from(since), userId, userId, userId);
        List<TeamMatchResponse> matches = new ArrayList<>(ids.size());
        for (UUID id : ids) {
            matches.add(view(userId, id));
        }
        return matches;
    }

    private TeamMatchState lockVisible(UUID userId, UUID matchId) {
        TeamMatchState match = queries.find(matchId, true).orElseThrow(TeamMatchService::notFound);
        if (!queries.canView(match, userId)) {
            throw notFound();
        }
        return match;
    }

    private TeamMatchResponse view(UUID viewerId, UUID matchId) {
        TeamMatchState match = queries.find(matchId, false).orElseThrow(TeamMatchService::notFound);
        List<String> roles = new ArrayList<>();
        if (queries.isManager(match.homeTeamId(), viewerId)) {
            roles.add("HOME_MANAGER");
        }
        if (queries.isManager(match.awayTeamId(), viewerId)) {
            roles.add("AWAY_MANAGER");
        }
        if (viewerId.equals(match.refereeUserId())) {
            roles.add("REFEREE");
        }
        if (queries.onRoster(matchId, viewerId)) {
            roles.add("PLAYER");
        }
        List<TeamMatchRosterEntry> roster = jdbcTemplate.query("""
                SELECT r.user_id, p.username, p.display_name, r.team_id, r.checked_in_at, r.check_in_method,
                       EXISTS (SELECT 1 FROM team_match_no_show_reports n
                               WHERE n.team_match_id = r.team_match_id AND n.reported_user_id = r.user_id
                                 AND n.reporter_user_id = ?) AS reported_by_viewer
                FROM team_match_roster r
                JOIN player_profiles p ON p.user_id = r.user_id
                WHERE r.team_match_id = ?
                ORDER BY CASE WHEN r.team_id = ? THEN 0 ELSE 1 END, LOWER(p.username)
                """, (rs, row) -> new TeamMatchRosterEntry(
                rs.getObject("user_id", UUID.class),
                rs.getString("username"),
                rs.getString("display_name"),
                rs.getObject("team_id", UUID.class),
                instant(rs, "checked_in_at"),
                rs.getString("check_in_method"),
                rs.getBoolean("reported_by_viewer")), viewerId, matchId, match.homeTeamId());
        return jdbcTemplate.queryForObject("""
                SELECT m.id, m.activity_slug, m.home_team_id, home.name AS home_name,
                       m.away_team_id, away.name AS away_name, m.challenged_by_user_id,
                       m.referee_user_id, referee.username AS referee_username,
                       m.start_at, m.end_at, m.location, m.message, m.status, m.roster_locked_at, m.created_at
                FROM team_matches m
                JOIN official_teams home ON home.id = m.home_team_id
                JOIN official_teams away ON away.id = m.away_team_id
                LEFT JOIN player_profiles referee ON referee.user_id = m.referee_user_id
                WHERE m.id = ?
                """, (rs, row) -> new TeamMatchResponse(
                rs.getObject("id", UUID.class),
                rs.getString("activity_slug"),
                rs.getObject("home_team_id", UUID.class),
                rs.getString("home_name"),
                rs.getObject("away_team_id", UUID.class),
                rs.getString("away_name"),
                rs.getObject("challenged_by_user_id", UUID.class),
                rs.getObject("referee_user_id", UUID.class),
                rs.getString("referee_username"),
                rs.getTimestamp("start_at").toInstant(),
                rs.getTimestamp("end_at").toInstant(),
                rs.getString("location"),
                rs.getString("message"),
                TeamMatchStatus.valueOf(rs.getString("status")),
                instant(rs, "roster_locked_at"),
                rs.getTimestamp("start_at").toInstant().minus(checkInOpensBefore),
                List.copyOf(roles),
                roster,
                rs.getTimestamp("created_at").toInstant()), matchId);
    }

    private TeamRow activeTeam(UUID teamId) {
        return jdbcTemplate.query("""
                SELECT id, activity_slug, owner_user_id FROM official_teams
                WHERE id = ? AND status IN ('PENDING', 'ACTIVE')
                """, (rs, row) -> new TeamRow(
                rs.getObject("id", UUID.class),
                rs.getString("activity_slug"),
                rs.getObject("owner_user_id", UUID.class)), teamId)
                .stream().findFirst()
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, "Official team not found"));
    }

    private static Instant instant(ResultSet rs, String column) throws SQLException {
        Timestamp value = rs.getTimestamp(column);
        return value == null ? null : value.toInstant();
    }

    private static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    static ApiException notFound() {
        return new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, "Team match not found");
    }

    private record TeamRow(UUID id, String activitySlug, UUID ownerId) {}
}
