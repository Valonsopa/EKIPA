package app.ekipa.api.teammatch;

import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Check-in for team matches, by QR code or by the assigned referee.
 *
 * <p>QR: a rostered player asks for a token and shows it as a QR code; the referee or an owner/captain of
 * either team scans it. The token is HMAC-signed, bound to the match and the player, expires quickly and
 * can be used once. A QR code is attendance evidence only, not proof of identity.
 *
 * <p>Check-in is open from {@code check-in-opens-before} ahead of the start until the end of a confirmed
 * match. Checking in a player who is already checked in keeps the first check-in.
 */
@Service
public class TeamMatchCheckInService {
    private final JdbcTemplate jdbcTemplate;
    private final TeamMatchQueries queries;
    private final CheckInTokenSigner signer;
    private final Clock clock;
    private final Duration checkInOpensBefore;
    private final Duration tokenTtl;

    public TeamMatchCheckInService(
            JdbcTemplate jdbcTemplate,
            TeamMatchQueries queries,
            CheckInTokenSigner signer,
            Clock clock,
            @Value("${app.team-match.check-in-opens-before:PT60M}") Duration checkInOpensBefore,
            @Value("${app.team-match.check-in-token-ttl:PT2M}") Duration tokenTtl) {
        this.jdbcTemplate = jdbcTemplate;
        this.queries = queries;
        this.signer = signer;
        this.clock = clock;
        this.checkInOpensBefore = checkInOpensBefore;
        this.tokenTtl = tokenTtl;
    }

    /** Issues a new QR token for the calling player. */
    @Transactional
    public CheckInTokenResponse issueToken(UUID userId, UUID matchId) {
        requireSigner();
        TeamMatchState match = queries.find(matchId, false).orElseThrow(TeamMatchService::notFound);
        if (!queries.canView(match, userId)) {
            throw TeamMatchService.notFound();
        }
        if (!queries.onRoster(matchId, userId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.NOT_ON_ROSTER);
        }
        Instant now = clock.instant();
        requireWindow(match, now);
        UUID nonce = UUID.randomUUID();
        Instant expiresAt = Instant.ofEpochSecond(now.plus(tokenTtl).getEpochSecond());
        jdbcTemplate.update("""
                INSERT INTO team_match_check_in_tokens (id, team_match_id, user_id, issued_at, expires_at)
                VALUES (?, ?, ?, ?, ?)
                """, nonce, matchId, userId, Timestamp.from(now), Timestamp.from(expiresAt));
        String token = signer.sign(new CheckInTokenSigner.Claims(matchId, userId, nonce, expiresAt));
        return new CheckInTokenResponse(matchId, userId, token, expiresAt);
    }

    /** The referee or an owner/captain of either team scans a player's QR token. */
    @Transactional
    public TeamMatchRosterEntry checkInWithQr(UUID scannerId, UUID matchId, String token) {
        requireSigner();
        TeamMatchState match = queries.find(matchId, true).orElseThrow(TeamMatchService::notFound);
        if (!queries.canView(match, scannerId)) {
            throw TeamMatchService.notFound();
        }
        if (!scannerId.equals(match.refereeUserId())
                && !queries.isManager(match.homeTeamId(), scannerId)
                && !queries.isManager(match.awayTeamId(), scannerId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.NOT_MATCH_PARTICIPANT);
        }
        Instant now = clock.instant();
        requireWindow(match, now);
        CheckInTokenSigner.Claims claims = signer.verify(token.trim())
                .filter(verified -> verified.matchId().equals(matchId))
                .orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.CHECK_IN_TOKEN_INVALID));
        if (!claims.expiresAt().isAfter(now)) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.CHECK_IN_TOKEN_EXPIRED);
        }
        int used = jdbcTemplate.update("""
                UPDATE team_match_check_in_tokens SET used_at = ?, used_by = ?
                WHERE id = ? AND team_match_id = ? AND user_id = ? AND used_at IS NULL AND expires_at > ?
                """, Timestamp.from(now), scannerId, claims.nonce(), matchId, claims.userId(), Timestamp.from(now));
        if (used == 0) {
            Integer issued = jdbcTemplate.queryForObject("""
                    SELECT COUNT(*) FROM team_match_check_in_tokens
                    WHERE id = ? AND team_match_id = ? AND user_id = ?
                    """, Integer.class, claims.nonce(), matchId, claims.userId());
            throw issued != null && issued > 0
                    ? new ApiException(HttpStatus.CONFLICT, ErrorCode.CHECK_IN_TOKEN_USED)
                    : new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.CHECK_IN_TOKEN_INVALID);
        }
        return checkIn(matchId, claims.userId(), scannerId, "QR", now);
    }

    /** The assigned referee checks a rostered player in by hand. */
    @Transactional
    public TeamMatchRosterEntry refereeCheckIn(UUID refereeId, UUID matchId, UUID playerId) {
        TeamMatchState match = queries.find(matchId, true).orElseThrow(TeamMatchService::notFound);
        if (!queries.canView(match, refereeId)) {
            throw TeamMatchService.notFound();
        }
        if (!refereeId.equals(match.refereeUserId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.REFEREE_NOT_ASSIGNED);
        }
        Instant now = clock.instant();
        requireWindow(match, now);
        return checkIn(matchId, playerId, refereeId, "REFEREE", now);
    }

    private TeamMatchRosterEntry checkIn(UUID matchId, UUID playerId, UUID actorId, String method, Instant now) {
        int updated = jdbcTemplate.update("""
                UPDATE team_match_roster SET checked_in_at = ?, checked_in_by = ?, check_in_method = ?
                WHERE team_match_id = ? AND user_id = ? AND checked_in_at IS NULL
                """, Timestamp.from(now), actorId, method, matchId, playerId);
        if (updated == 0 && !queries.onRoster(matchId, playerId)) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.NOT_ON_ROSTER);
        }
        List<TeamMatchRosterEntry> entries = jdbcTemplate.query("""
                SELECT r.user_id, p.username, p.display_name, r.team_id, r.checked_in_at, r.check_in_method
                FROM team_match_roster r JOIN player_profiles p ON p.user_id = r.user_id
                WHERE r.team_match_id = ? AND r.user_id = ?
                """, (rs, row) -> new TeamMatchRosterEntry(
                rs.getObject("user_id", UUID.class),
                rs.getString("username"),
                rs.getString("display_name"),
                rs.getObject("team_id", UUID.class),
                rs.getTimestamp("checked_in_at").toInstant(),
                rs.getString("check_in_method"),
                false), matchId, playerId);
        return entries.getFirst();
    }

    private void requireWindow(TeamMatchState match, Instant now) {
        if (match.status() != TeamMatchStatus.CONFIRMED
                || now.isBefore(match.startAt().minus(checkInOpensBefore))
                || !now.isBefore(match.endAt())) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.CHECK_IN_WINDOW_CLOSED);
        }
    }

    private void requireSigner() {
        if (!signer.isAvailable()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, ErrorCode.CHECK_IN_UNAVAILABLE);
        }
    }
}
