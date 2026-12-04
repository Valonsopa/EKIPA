package app.ekipa.api.team;

import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import app.ekipa.api.error.FieldErrorCode;
import app.ekipa.api.block.BlockService;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Official teams telling others they are available to play. A team has at most one open
 * announcement at a time; owners and captains manage it. Listing respects the owner's profile
 * visibility and the shared block rules, and hides announcements that have expired.
 */
@Service
public class TeamAvailabilityService {
    static final Duration MIN_DURATION = Duration.ofMinutes(15);
    static final Duration MAX_DURATION = Duration.ofDays(7);
    private static final int MAX_RESULTS = 50;

    /** Needs, in order: viewer, viewer, viewer (viewer status), locale. */
    private static final String SELECT = """
            SELECT ta.id, ta.team_id, t.name AS team_name, p.username AS owner_username,
                   ta.activity_slug, a.name AS activity_name,
                   (SELECT COUNT(*) FROM official_team_memberships m WHERE m.team_id = t.id) AS member_count,
                   ta.mode, ta.format_code, ta.city, ta.platform, ta.message, ta.status,
                   ta.available_from, ta.available_until, ta.expires_at, ta.created_at, ta.updated_at,
                   CASE WHEN t.owner_user_id = ? THEN 'OWNER'
                        WHEN EXISTS (SELECT 1 FROM official_team_memberships vm
                                     WHERE vm.team_id = t.id AND vm.user_id = ? AND vm.role = 'CAPTAIN')
                        THEN 'CAPTAIN'
                        WHEN EXISTS (SELECT 1 FROM official_team_memberships vm
                                     WHERE vm.team_id = t.id AND vm.user_id = ?)
                        THEN 'MEMBER' ELSE 'NONE' END AS viewer_status
            FROM team_availability ta
            JOIN official_teams t ON t.id = ta.team_id
            JOIN player_profiles p ON p.user_id = t.owner_user_id
            JOIN activity_translations a ON a.activity_slug = ta.activity_slug AND a.locale = ?
            """;

    private final JdbcTemplate jdbcTemplate;
    private final Clock clock;

    public TeamAvailabilityService(JdbcTemplate jdbcTemplate, Clock clock) {
        this.jdbcTemplate = jdbcTemplate;
        this.clock = clock;
    }

    @Transactional
    public TeamAvailabilityResponse create(UUID userId, UUID teamId, TeamAvailabilityCreateRequest request) {
        ManagedTeam team = lockManagedTeam(userId, teamId);
        Instant now = clock.instant();
        expireDue(now);
        validateExpiry(request.expiresAt(), now);
        validateWindow(request.availableFrom(), request.availableUntil(), request.expiresAt(), now);
        String format = blankToNull(request.formatCode());
        if (format != null) {
            format = format.toLowerCase(Locale.ROOT);
            Integer formats = jdbcTemplate.queryForObject("""
                    SELECT COUNT(*) FROM activity_formats WHERE activity_slug = ? AND code = ?
                    """, Integer.class, team.activitySlug(), format);
            if (formats == null || formats == 0) {
                throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.UNPROCESSABLE, "Activity format is unavailable");
            }
        }
        Integer open = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM team_availability WHERE team_id = ? AND status = 'OPEN'
                """, Integer.class, teamId);
        if (open != null && open > 0) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.CONFLICT, "The team already has an open availability");
        }
        UUID id = UUID.randomUUID();
        jdbcTemplate.update("""
                INSERT INTO team_availability
                    (id, team_id, created_by_user_id, activity_slug, mode, format_code, city, platform,
                     message, status, available_from, available_until, expires_at, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', ?, ?, ?, ?, ?)
                """,
                id, teamId, userId, team.activitySlug(), request.mode().name(), format,
                blankToNull(request.city()), blankToNull(request.platform()), blankToNull(request.message()),
                timestamp(request.availableFrom()), timestamp(request.availableUntil()),
                timestamp(request.expiresAt()), timestamp(now), timestamp(now));
        return find(id, userId, "sq");
    }

    @Transactional
    public TeamAvailabilityResponse update(UUID userId, UUID availabilityId, TeamAvailabilityUpdateRequest request) {
        UUID teamId = jdbcTemplate.query(
                "SELECT team_id FROM team_availability WHERE id = ?",
                resultSet -> resultSet.next() ? resultSet.getObject(1, UUID.class) : null,
                availabilityId);
        if (teamId == null) {
            throw notFound();
        }
        lockManagedTeam(userId, teamId);
        Instant now = clock.instant();
        expireDue(now);
        TeamAvailabilityResponse current = find(availabilityId, userId, "sq");
        if (current.status() == TeamAvailabilityStatus.EXPIRED) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.CONFLICT, "Expired availability cannot be changed");
        }
        if (request.mode() == null && request.city() == null && request.platform() == null
                && request.message() == null && request.expiresAt() == null && request.status() == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.BAD_REQUEST, "At least one field is required");
        }
        TeamAvailabilityStatus status = request.status() == null ? current.status() : request.status();
        if (status == TeamAvailabilityStatus.EXPIRED) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.UNPROCESSABLE, "Expiry is managed by the server");
        }
        if (status == TeamAvailabilityStatus.OPEN && current.status() != TeamAvailabilityStatus.OPEN) {
            Integer otherOpen = jdbcTemplate.queryForObject("""
                    SELECT COUNT(*) FROM team_availability WHERE team_id = ? AND status = 'OPEN' AND id <> ?
                    """, Integer.class, teamId, availabilityId);
            if (otherOpen != null && otherOpen > 0) {
                throw new ApiException(HttpStatus.CONFLICT, ErrorCode.CONFLICT, "The team already has an open availability");
            }
        }
        Instant expiresAt = request.expiresAt() == null ? current.expiresAt() : request.expiresAt();
        if (request.expiresAt() != null || status == TeamAvailabilityStatus.OPEN) {
            validateExpiry(expiresAt, now);
        }
        if (current.availableUntil() != null && current.availableUntil().isAfter(expiresAt)) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.UNPROCESSABLE, "Availability window must end before expiry");
        }
        jdbcTemplate.update("""
                UPDATE team_availability
                SET mode = ?, city = ?, platform = ?, message = ?, expires_at = ?, status = ?, updated_at = ?
                WHERE id = ?
                """,
                (request.mode() == null ? current.mode() : request.mode()).name(),
                request.city() == null ? current.city() : blankToNull(request.city()),
                request.platform() == null ? current.platform() : blankToNull(request.platform()),
                request.message() == null ? current.message() : blankToNull(request.message()),
                timestamp(expiresAt), status.name(), timestamp(now), availabilityId);
        return find(availabilityId, userId, "sq");
    }

    /**
     * Open, unexpired announcements the viewer may see. {@code teamId} limits the list to one team.
     * Expired announcements are marked EXPIRED before listing.
     */
    @Transactional
    public List<TeamAvailabilityResponse> list(
            UUID viewerId, String activitySlug, String city, TeamAvailabilityMode mode, UUID teamId, String locale) {
        Instant now = clock.instant();
        expireDue(now);
        String activity = blankToNull(activitySlug) == null ? null : activitySlug.trim().toLowerCase(Locale.ROOT);
        String normalizedCity = blankToNull(city) == null ? null : city.trim().toLowerCase(Locale.ROOT);
        if (normalizedCity != null && normalizedCity.length() > 120) {
            throw ApiException.invalidField("city", FieldErrorCode.TOO_LONG);
        }
        String modeName = mode == null ? null : mode.name();
        return jdbcTemplate.query(BlockService.sql(SELECT + """
                WHERE ta.status = 'OPEN' AND ta.expires_at > ?
                  AND (ta.available_until IS NULL OR ta.available_until > ?)
                  AND t.status IN ('PENDING', 'ACTIVE')
                  AND (t.owner_user_id = ? OR p.visibility = 'PUBLIC' OR EXISTS (
                          SELECT 1 FROM official_team_memberships vm
                          WHERE vm.team_id = t.id AND vm.user_id = ?)
                       OR (p.visibility = 'FRIENDS' AND EXISTS (
                          SELECT 1 FROM friendships f
                          WHERE (f.low_user_id = ? AND f.high_user_id = t.owner_user_id)
                             OR (f.high_user_id = ? AND f.low_user_id = t.owner_user_id))))
                  AND NOT_BLOCKED(?, t.owner_user_id)
                  AND NOT_BLOCKED(?, ta.created_by_user_id)
                  AND (CAST(? AS VARCHAR) IS NULL OR ta.activity_slug = CAST(? AS VARCHAR))
                  AND (CAST(? AS VARCHAR) IS NULL
                       OR POSITION(CAST(? AS VARCHAR) IN LOWER(COALESCE(ta.city, ''))) > 0)
                  AND (CAST(? AS VARCHAR) IS NULL OR ta.mode = CAST(? AS VARCHAR))
                  AND (CAST(? AS UUID) IS NULL OR ta.team_id = CAST(? AS UUID))
                ORDER BY ta.expires_at, LOWER(t.name), ta.id
                LIMIT ?
                """),
                this::map,
                viewerId, viewerId, viewerId, normalizeLocale(locale),
                timestamp(now), timestamp(now),
                viewerId, viewerId, viewerId, viewerId,
                viewerId, viewerId,
                viewerId, viewerId,
                activity, activity,
                normalizedCity, normalizedCity,
                modeName, modeName,
                teamId, teamId,
                MAX_RESULTS);
    }

    private TeamAvailabilityResponse find(UUID id, UUID viewerId, String locale) {
        List<TeamAvailabilityResponse> rows = jdbcTemplate.query(SELECT + " WHERE ta.id = ?",
                this::map, viewerId, viewerId, viewerId, locale, id);
        return rows.stream().findFirst().orElseThrow(TeamAvailabilityService::notFound);
    }

    /** Locks the team row and checks that the user is its owner or a captain. */
    private ManagedTeam lockManagedTeam(UUID userId, UUID teamId) {
        jdbcTemplate.queryForList(
                "SELECT id FROM official_teams WHERE id = ? FOR UPDATE", UUID.class, teamId);
        List<ManagedTeam> teams = jdbcTemplate.query("""
                SELECT t.activity_slug, m.role
                FROM official_teams t
                LEFT JOIN official_team_memberships m ON m.team_id = t.id AND m.user_id = ?
                WHERE t.id = ? AND t.status IN ('PENDING', 'ACTIVE')
                """, (resultSet, rowNumber) -> new ManagedTeam(
                        resultSet.getString("activity_slug"), resultSet.getString("role")),
                userId, teamId);
        if (teams.isEmpty() || teams.get(0).role() == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, "Official team not found");
        }
        if (!List.of("OWNER", "CAPTAIN").contains(teams.get(0).role())) {
            throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.FORBIDDEN, "Only team owners and captains can manage availability");
        }
        return teams.get(0);
    }

    private void expireDue(Instant now) {
        jdbcTemplate.update("""
                UPDATE team_availability SET status = 'EXPIRED', updated_at = ?
                WHERE status = 'OPEN' AND expires_at <= ?
                """, timestamp(now), timestamp(now));
    }

    private static void validateExpiry(Instant expiresAt, Instant now) {
        if (!expiresAt.isAfter(now.plus(MIN_DURATION)) || expiresAt.isAfter(now.plus(MAX_DURATION))) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.UNPROCESSABLE, "Expiry must be 15 minutes to 7 days in the future");
        }
    }

    private static void validateWindow(Instant from, Instant until, Instant expiresAt, Instant now) {
        if ((from == null) != (until == null)) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.UNPROCESSABLE, "Availability start and end must be provided together");
        }
        if (from != null && (!until.isAfter(now) || !until.isAfter(from) || until.isAfter(expiresAt))) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.UNPROCESSABLE, "Availability window must not have ended and must end before expiry");
        }
    }

    private static String normalizeLocale(String locale) {
        String normalized = locale == null ? "sq" : locale.toLowerCase(Locale.ROOT);
        if (!List.of("sq", "mk", "en").contains(normalized)) {
            throw ApiException.invalidField("locale", FieldErrorCode.INVALID_FORMAT);
        }
        return normalized;
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private static Timestamp timestamp(Instant value) {
        return value == null ? null : Timestamp.from(value);
    }

    private static Instant instant(ResultSet resultSet, String column) throws SQLException {
        Timestamp value = resultSet.getTimestamp(column);
        return value == null ? null : value.toInstant();
    }

    private TeamAvailabilityResponse map(ResultSet resultSet, int rowNumber) throws SQLException {
        return new TeamAvailabilityResponse(
                resultSet.getObject("id", UUID.class),
                resultSet.getObject("team_id", UUID.class),
                resultSet.getString("team_name"),
                resultSet.getString("owner_username"),
                resultSet.getString("activity_slug"),
                resultSet.getString("activity_name"),
                resultSet.getInt("member_count"),
                TeamAvailabilityMode.valueOf(resultSet.getString("mode")),
                resultSet.getString("format_code"),
                resultSet.getString("city"),
                resultSet.getString("platform"),
                resultSet.getString("message"),
                TeamAvailabilityStatus.valueOf(resultSet.getString("status")),
                instant(resultSet, "available_from"),
                instant(resultSet, "available_until"),
                instant(resultSet, "expires_at"),
                instant(resultSet, "created_at"),
                instant(resultSet, "updated_at"),
                OfficialTeamViewerStatus.valueOf(resultSet.getString("viewer_status")));
    }

    private static ApiException notFound() {
        return new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, "Team availability not found");
    }

    private record ManagedTeam(String activitySlug, String role) {
    }
}
