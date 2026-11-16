package app.ekipa.api.match;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class MatchService {
    private static final String RESPONSE_SELECT = """
            SELECT CASE
                       WHEN m.owner_id = ? THEN 'OWNER'
                       WHEN EXISTS (
                           SELECT 1 FROM match_participants viewer
                           WHERE viewer.match_id = m.id AND viewer.user_id = ?
                       ) THEN 'PARTICIPANT'
                       WHEN EXISTS (
                           SELECT 1 FROM match_waitlist viewer
                           WHERE viewer.match_id = m.id AND viewer.user_id = ?
                               AND viewer.offer_expires_at > CURRENT_TIMESTAMP
                       ) THEN 'OFFERED'
                       WHEN EXISTS (
                           SELECT 1 FROM match_waitlist viewer
                           WHERE viewer.match_id = m.id AND viewer.user_id = ?
                       ) THEN 'WAITLISTED'
                       ELSE 'NONE'
                   END AS viewer_status,
                   (SELECT viewer.offer_expires_at FROM match_waitlist viewer
                    WHERE viewer.match_id = m.id AND viewer.user_id = ?) AS viewer_offer_expires_at,
                   m.id, m.owner_id, p.username AS owner_username, p.display_name AS owner_display_name,
                   m.activity_slug, m.title, m.description, m.start_at, m.end_at, m.max_players,
                   (SELECT COUNT(*) FROM match_participants mp WHERE mp.match_id = m.id) AS participant_count,
                   (SELECT COUNT(*) FROM match_waitlist mw
                    WHERE mw.match_id = m.id AND mw.offer_expires_at > CURRENT_TIMESTAMP) AS offered_count,
                   m.status, m.created_at
            FROM matches m
            JOIN player_profiles p ON p.user_id = m.owner_id
            """;

    private final JdbcTemplate jdbcTemplate;
    private final Clock clock;
    private final Duration waitlistOfferDuration;

    public MatchService(
            JdbcTemplate jdbcTemplate,
            Clock clock,
            @Value("${app.match.waitlist-offer-duration:PT10M}") Duration waitlistOfferDuration) {
        this.jdbcTemplate = jdbcTemplate;
        this.clock = clock;
        this.waitlistOfferDuration = waitlistOfferDuration;
    }

    @Transactional
    public MatchResponse create(UUID userId, MatchCreateRequest request) {
        String activitySlug = request.activitySlug().trim().toLowerCase(Locale.ROOT);
        Integer selected = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM player_activities
                WHERE user_id = ? AND activity_slug = ?
                """, Integer.class, userId, activitySlug);
        if (selected == null || selected == 0) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Activity is not selected on profile");
        }

        Instant now = clock.instant();
        if (!request.startAt().isAfter(now) || !request.endAt().isAfter(request.startAt())) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Match time window is invalid");
        }
        UUID id = UUID.randomUUID();
        jdbcTemplate.update("""
                INSERT INTO matches
                    (id, owner_id, activity_slug, title, description, start_at, end_at,
                     max_players, status, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', ?, ?)
                """,
                id,
                userId,
                activitySlug,
                request.title().trim(),
                normalize(request.description()),
                timestamp(request.startAt()),
                timestamp(request.endAt()),
                request.maxPlayers(),
                timestamp(now),
                timestamp(now));
        jdbcTemplate.update("""
                INSERT INTO match_participants (match_id, user_id, joined_at) VALUES (?, ?, ?)
                """, id, userId, timestamp(now));
        return findOwned(id, userId);
    }

    @Transactional
    public List<MatchResponse> list(UUID userId, String activitySlug, String query) {
        expireDueWaitlistOffers();
        String normalizedActivity = activitySlug == null || activitySlug.isBlank()
                ? null : activitySlug.trim().toLowerCase(Locale.ROOT);
        String normalizedQuery = query == null || query.isBlank()
                ? null : query.trim().toLowerCase(Locale.ROOT);
        if (normalizedQuery != null && (normalizedQuery.length() < 2 || normalizedQuery.length() > 50)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Search query must be 2 to 50 characters");
        }
        Instant now = clock.instant();
        return jdbcTemplate.query("""
                %s
                WHERE (m.owner_id = ? OR (m.status IN ('OPEN', 'FULL') AND m.start_at > ?))
                    AND (m.owner_id = ? OR NOT EXISTS (
                        SELECT 1 FROM user_blocks b
                        WHERE (b.blocker_user_id = ? AND b.blocked_user_id = m.owner_id)
                            OR (b.blocker_user_id = m.owner_id AND b.blocked_user_id = ?)
                    ))
                    AND (m.owner_id = ? OR p.visibility = 'PUBLIC' OR (
                        p.visibility = 'FRIENDS' AND EXISTS (
                            SELECT 1 FROM friendships f
                            WHERE (f.low_user_id = ? AND f.high_user_id = m.owner_id)
                                OR (f.high_user_id = ? AND f.low_user_id = m.owner_id)
                        )
                    ))
                    AND (CAST(? AS VARCHAR) IS NULL OR m.activity_slug = CAST(? AS VARCHAR))
                    AND (CAST(? AS VARCHAR) IS NULL OR POSITION(? IN LOWER(m.title)) > 0
                         OR POSITION(? IN LOWER(COALESCE(m.description, ''))) > 0)
                ORDER BY CASE WHEN m.owner_id = ? THEN 0 ELSE 1 END, m.start_at, m.created_at
                LIMIT 50
                """.formatted(RESPONSE_SELECT),
                this::mapResponse,
                userId,
                userId,
                userId,
                userId,
                userId,
                userId,
                timestamp(now),
                userId,
                userId,
                userId,
                userId,
                userId,
                userId,
                normalizedActivity,
                normalizedActivity,
                normalizedQuery,
                normalizedQuery,
                normalizedQuery,
                userId);
    }

    @Transactional
    public MatchResponse get(UUID userId, UUID matchId) {
        expireWaitlistOffersForMatch(matchId);
        Instant now = clock.instant();
        List<MatchResponse> rows = jdbcTemplate.query("""
                %s
                WHERE m.id = ?
                    AND (m.owner_id = ? OR (m.status IN ('OPEN', 'FULL') AND m.start_at > ?))
                    AND (m.owner_id = ? OR NOT EXISTS (
                        SELECT 1 FROM user_blocks b
                        WHERE (b.blocker_user_id = ? AND b.blocked_user_id = m.owner_id)
                            OR (b.blocker_user_id = m.owner_id AND b.blocked_user_id = ?)
                    ))
                    AND (m.owner_id = ? OR p.visibility = 'PUBLIC' OR (
                        p.visibility = 'FRIENDS' AND EXISTS (
                            SELECT 1 FROM friendships f
                            WHERE (f.low_user_id = ? AND f.high_user_id = m.owner_id)
                                OR (f.high_user_id = ? AND f.low_user_id = m.owner_id)
                        )
                    ))
                """.formatted(RESPONSE_SELECT),
                this::mapResponse,
                userId,
                userId,
                userId,
                userId,
                userId,
                matchId,
                userId,
                timestamp(now),
                userId,
                userId,
                userId,
                userId,
                userId,
                userId);
        return rows.stream().findFirst().orElseThrow(MatchService::notFound);
    }

    @Transactional
    public MatchResponse join(UUID userId, UUID matchId) {
        MatchResponse match = lockVisibleMatch(userId, matchId);
        ensureSelectedActivity(userId, match.activitySlug());
        if (match.status() != MatchStatus.OPEN || match.availableSpots() == 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Match has no available places");
        }
        if (isParticipant(matchId, userId) || isWaitlisted(matchId, userId)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "User already joined or is waitlisted");
        }
        jdbcTemplate.update("""
                INSERT INTO match_participants (match_id, user_id, joined_at) VALUES (?, ?, ?)
                """, matchId, userId, timestamp(clock.instant()));
        refreshStatus(matchId);
        return findVisibleMatch(userId, matchId);
    }

    @Transactional
    public MatchResponse waitlist(UUID userId, UUID matchId) {
        MatchResponse match = lockVisibleMatch(userId, matchId);
        ensureSelectedActivity(userId, match.activitySlug());
        if (match.status() != MatchStatus.FULL) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Waitlist is available only for full matches");
        }
        if (isParticipant(matchId, userId) || isWaitlisted(matchId, userId)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "User already joined or is waitlisted");
        }
        jdbcTemplate.update("""
                INSERT INTO match_waitlist (match_id, user_id, created_at) VALUES (?, ?, ?)
                """, matchId, userId, timestamp(clock.instant()));
        return findVisibleMatch(userId, matchId);
    }

    @Transactional
    public MatchResponse leave(UUID userId, UUID matchId) {
        MatchResponse match = lockVisibleMatch(userId, matchId);
        if (match.ownerId().equals(userId)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Match owner must cancel the match");
        }
        int deleted = jdbcTemplate.update(
                "DELETE FROM match_participants WHERE match_id = ? AND user_id = ?", matchId, userId);
        if (deleted == 0) {
            boolean hadOffer = match.viewerStatus() == MatchViewerStatus.OFFERED;
            int removedFromWaitlist = jdbcTemplate.update(
                    "DELETE FROM match_waitlist WHERE match_id = ? AND user_id = ?", matchId, userId);
            if (removedFromWaitlist == 0) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "User is not a match participant");
            }
            if (hadOffer) {
                promoteWaitlisted(matchId);
                refreshStatus(matchId);
            }
            return findVisibleMatch(userId, matchId);
        }
        promoteWaitlisted(matchId);
        refreshStatus(matchId);
        return findVisibleMatch(userId, matchId);
    }

    @Transactional
    public MatchResponse acceptOffer(UUID userId, UUID matchId) {
        MatchResponse match = lockVisibleMatch(userId, matchId);
        ensureSelectedActivity(userId, match.activitySlug());
        int removed = jdbcTemplate.update("""
                DELETE FROM match_waitlist
                WHERE match_id = ? AND user_id = ? AND offer_expires_at > ?
                """, matchId, userId, timestamp(clock.instant()));
        if (removed == 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "No active waitlist offer");
        }
        jdbcTemplate.update("""
                INSERT INTO match_participants (match_id, user_id, joined_at) VALUES (?, ?, ?)
                """, matchId, userId, timestamp(clock.instant()));
        refreshStatus(matchId);
        return findVisibleMatch(userId, matchId);
    }

    @Transactional
    public MatchResponse declineOffer(UUID userId, UUID matchId) {
        lockVisibleMatch(userId, matchId);
        int removed = jdbcTemplate.update("""
                DELETE FROM match_waitlist
                WHERE match_id = ? AND user_id = ? AND offer_expires_at > ?
                """, matchId, userId, timestamp(clock.instant()));
        if (removed == 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "No active waitlist offer");
        }
        promoteWaitlisted(matchId);
        refreshStatus(matchId);
        return findVisibleMatch(userId, matchId);
    }

    @Transactional
    public void cancel(UUID userId, UUID matchId) {
        List<UUID> locked = jdbcTemplate.queryForList(
                "SELECT id FROM matches WHERE id = ? AND owner_id = ? FOR UPDATE", UUID.class, matchId, userId);
        if (locked.isEmpty()) {
            throw notFound();
        }
        jdbcTemplate.update("""
                UPDATE matches SET status = 'CANCELLED', updated_at = ? WHERE id = ?
                """, timestamp(clock.instant()), matchId);
        jdbcTemplate.update("DELETE FROM match_waitlist WHERE match_id = ?", matchId);
    }

    private MatchResponse lockVisibleMatch(UUID userId, UUID matchId) {
        expireWaitlistOffersForMatch(matchId);
        List<UUID> locked = jdbcTemplate.queryForList("""
                SELECT m.id FROM matches m
                JOIN player_profiles p ON p.user_id = m.owner_id
                WHERE m.id = ? AND m.status IN ('OPEN', 'FULL') AND m.start_at > ?
                    AND NOT EXISTS (
                        SELECT 1 FROM user_blocks b
                        WHERE (b.blocker_user_id = ? AND b.blocked_user_id = m.owner_id)
                            OR (b.blocker_user_id = m.owner_id AND b.blocked_user_id = ?)
                    )
                    AND (m.owner_id = ? OR p.visibility = 'PUBLIC' OR (
                        p.visibility = 'FRIENDS' AND EXISTS (
                            SELECT 1 FROM friendships f
                            WHERE (f.low_user_id = ? AND f.high_user_id = m.owner_id)
                                OR (f.high_user_id = ? AND f.low_user_id = m.owner_id)
                        )
                    ))
                FOR UPDATE
                """, UUID.class, matchId, timestamp(clock.instant()),
                userId, userId, userId, userId, userId);
        if (locked.isEmpty()) {
            throw notFound();
        }
        return findVisibleMatch(userId, matchId);
    }

    private MatchResponse findOwned(UUID id, UUID userId) {
        List<MatchResponse> rows = jdbcTemplate.query(
                (RESPONSE_SELECT + " WHERE m.id = ? AND m.owner_id = ?"),
                this::mapResponse,
                userId,
                userId,
                userId,
                userId,
                userId,
                id,
                userId);
        return rows.stream().findFirst().orElseThrow(MatchService::notFound);
    }

    private MatchResponse findVisibleMatch(UUID userId, UUID matchId) {
        return get(userId, matchId);
    }

    private boolean isParticipant(UUID matchId, UUID userId) {
        return exists("SELECT COUNT(*) FROM match_participants WHERE match_id = ? AND user_id = ?", matchId, userId);
    }

    private void ensureSelectedActivity(UUID userId, String activitySlug) {
        Integer selected = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM player_activities
                WHERE user_id = ? AND activity_slug = ?
                """, Integer.class, userId, activitySlug);
        if (selected == null || selected == 0) {
            throw new ResponseStatusException(
                    HttpStatus.UNPROCESSABLE_ENTITY, "Activity is not selected on profile");
        }
    }

    private boolean isWaitlisted(UUID matchId, UUID userId) {
        return exists("SELECT COUNT(*) FROM match_waitlist WHERE match_id = ? AND user_id = ?", matchId, userId);
    }

    private boolean exists(String sql, UUID matchId, UUID userId) {
        Integer count = jdbcTemplate.queryForObject(sql, Integer.class, matchId, userId);
        return count != null && count > 0;
    }

    private void promoteWaitlisted(UUID matchId) {
        Integer availableCapacity = jdbcTemplate.queryForObject("""
                SELECT m.max_players
                    - (SELECT COUNT(*) FROM match_participants mp WHERE mp.match_id = m.id)
                    - (SELECT COUNT(*) FROM match_waitlist mw
                       WHERE mw.match_id = m.id AND mw.offer_expires_at > ?)
                FROM matches m WHERE m.id = ?
                """, Integer.class, timestamp(clock.instant()), matchId);
        if (availableCapacity == null || availableCapacity <= 0) {
            return;
        }
        Integer activeOffers = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM match_waitlist
                WHERE match_id = ? AND offer_expires_at > ?
                """, Integer.class, matchId, timestamp(clock.instant()));
        if (activeOffers != null && activeOffers > 0) {
            return;
        }
        List<UUID> rows = jdbcTemplate.queryForList("""
                SELECT w.user_id
                FROM match_waitlist w
                JOIN matches m ON m.id = w.match_id
                WHERE w.match_id = ?
                    AND EXISTS (
                        SELECT 1 FROM player_activities pa
                        WHERE pa.user_id = w.user_id AND pa.activity_slug = m.activity_slug
                    )
                    AND NOT EXISTS (
                        SELECT 1 FROM user_blocks b
                        WHERE (b.blocker_user_id = w.user_id AND b.blocked_user_id = m.owner_id)
                            OR (b.blocker_user_id = m.owner_id AND b.blocked_user_id = w.user_id)
                    )
                    AND w.offer_expires_at IS NULL
                ORDER BY w.created_at, w.user_id LIMIT 1
                """, UUID.class, matchId);
        if (rows.isEmpty()) {
            return;
        }
        UUID userId = rows.get(0);
        Instant now = clock.instant();
        jdbcTemplate.update("""
                UPDATE match_waitlist SET offered_at = ?, offer_expires_at = ?
                WHERE match_id = ? AND user_id = ?
                """,
                timestamp(now),
                timestamp(now.plus(waitlistOfferDuration)),
                matchId,
                userId);
    }

    private void refreshStatus(UUID matchId) {
        Instant now = clock.instant();
        jdbcTemplate.update("""
                UPDATE matches
                SET status = CASE WHEN (
                    (SELECT COUNT(*) FROM match_participants WHERE match_id = ?)
                    + (SELECT COUNT(*) FROM match_waitlist
                       WHERE match_id = ? AND offer_expires_at > ?)
                ) >= max_players THEN 'FULL' ELSE 'OPEN' END,
                updated_at = ?
                WHERE id = ?
                """, matchId, matchId, timestamp(now), timestamp(now), matchId);
    }

    private MatchResponse mapResponse(java.sql.ResultSet resultSet, int rowNumber) throws java.sql.SQLException {
        int maxPlayers = resultSet.getInt("max_players");
        int participantCount = resultSet.getInt("participant_count");
        int offeredCount = resultSet.getInt("offered_count");
        return new MatchResponse(
                resultSet.getObject("id", UUID.class),
                resultSet.getObject("owner_id", UUID.class),
                resultSet.getString("owner_username"),
                resultSet.getString("owner_display_name"),
                resultSet.getString("activity_slug"),
                resultSet.getString("title"),
                resultSet.getString("description"),
                resultSet.getTimestamp("start_at").toInstant(),
                resultSet.getTimestamp("end_at").toInstant(),
                maxPlayers,
                participantCount,
                Math.max(maxPlayers - participantCount - offeredCount, 0),
                MatchStatus.valueOf(resultSet.getString("status")),
                MatchViewerStatus.valueOf(resultSet.getString("viewer_status")),
                resultSet.getTimestamp("viewer_offer_expires_at") == null
                        ? null
                        : resultSet.getTimestamp("viewer_offer_expires_at").toInstant(),
                resultSet.getTimestamp("created_at").toInstant());
    }

    @Scheduled(fixedDelayString = "${app.match.waitlist-offer-check-ms:60000}")
    @Transactional
    public void expireDueWaitlistOffers() {
        Instant now = clock.instant();
        List<UUID> matchIds = jdbcTemplate.queryForList("""
                SELECT DISTINCT match_id FROM match_waitlist WHERE offer_expires_at <= ?
                """, UUID.class, timestamp(now));
        for (UUID matchId : matchIds) {
            expireWaitlistOffersForMatch(matchId);
        }
    }

    private void expireWaitlistOffersForMatch(UUID matchId) {
        Instant now = clock.instant();
        Integer expired = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM match_waitlist
                WHERE match_id = ? AND offer_expires_at <= ?
                """, Integer.class, matchId, timestamp(now));
        if (expired == null || expired == 0) {
            return;
        }
        List<UUID> locked = jdbcTemplate.queryForList(
                "SELECT id FROM matches WHERE id = ? FOR UPDATE", UUID.class, matchId);
        if (locked.isEmpty()) {
            return;
        }
        int removed = jdbcTemplate.update("""
                DELETE FROM match_waitlist WHERE match_id = ? AND offer_expires_at <= ?
                """, matchId, timestamp(now));
        if (removed > 0) {
            promoteWaitlisted(matchId);
            refreshStatus(matchId);
        }
    }

    private static String normalize(String value) {
        if (value == null) {
            return null;
        }
        String normalized = value.trim();
        return normalized.isEmpty() ? null : normalized;
    }

    private static java.sql.Timestamp timestamp(Instant value) {
        return java.sql.Timestamp.from(value);
    }

    private static ResponseStatusException notFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Match not found");
    }
}
