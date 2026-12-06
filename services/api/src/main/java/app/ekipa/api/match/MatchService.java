package app.ekipa.api.match;

import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import app.ekipa.api.error.FieldErrorCode;
import app.ekipa.api.error.FieldErrorCode;
import app.ekipa.api.block.BlockService;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class MatchService {
    private static final String INVITATION_COLUMNS = """
            i.id, i.match_id, m.title AS match_title, m.activity_slug,
            i.inviter_user_id, inviter.username AS inviter_username,
            i.invitee_user_id, invitee.username AS invitee_username,
            i.status, i.expires_at, i.created_at, i.updated_at
            """;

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
                   m.status, m.created_at, m.city, m.place, m.venue_id, m.format,
                   (SELECT r.result_text FROM casual_match_results r WHERE r.match_id = m.id) AS result_text,
                   (SELECT r.submitted_at FROM casual_match_results r WHERE r.match_id = m.id) AS result_submitted_at
            FROM matches m
            JOIN player_profiles p ON p.user_id = m.owner_id
            """;

    private final JdbcTemplate jdbcTemplate;
    private final BlockService blockService;
    private final Clock clock;
    private final Duration waitlistOfferDuration;
    private final Duration minStartLead;
    private final Duration maxStartAhead;
    private final app.ekipa.api.xp.XpService xpService;

    public MatchService(
            JdbcTemplate jdbcTemplate, BlockService blockService,
            Clock clock,
            @Value("${app.match.waitlist-offer-duration:PT10M}") Duration waitlistOfferDuration,
            @Value("${app.match.min-start-lead:PT15M}") Duration minStartLead,
            @Value("${app.match.max-start-ahead:P30D}") Duration maxStartAhead,
            app.ekipa.api.xp.XpService xpService) {
        this.xpService = xpService;
        this.jdbcTemplate = jdbcTemplate;
        this.blockService = blockService;
        this.clock = clock;
        this.waitlistOfferDuration = waitlistOfferDuration;
        this.minStartLead = minStartLead;
        this.maxStartAhead = maxStartAhead;
    }

    /** City, place and venue of a new match: a venue fills in a missing city and place. */
    private MatchPlace resolvePlace(MatchCreateRequest request) {
        String city = normalize(request.city());
        String place = normalize(request.place());
        if (request.venueId() == null) {
            return new MatchPlace(city, place, null);
        }
        List<MatchPlace> venues = jdbcTemplate.query("""
                SELECT id, name, city FROM venues WHERE id = ? AND active = TRUE
                """, (rs, row) -> new MatchPlace(rs.getString("city"), rs.getString("name"),
                        rs.getObject("id", UUID.class)), request.venueId());
        if (venues.isEmpty()) {
            throw ApiException.invalidField("venueId", FieldErrorCode.INVALID);
        }
        MatchPlace venue = venues.get(0);
        String venueCity = venue.city() == null || venue.city().length() > 60 ? null : venue.city();
        return new MatchPlace(city != null ? city : venueCity, place != null ? place : venue.place(),
                venue.venueId());
    }

    private record MatchPlace(String city, String place, UUID venueId) {
    }

    @Transactional
    public MatchResponse create(UUID userId, MatchCreateRequest request) {
        String activitySlug = request.activitySlug().trim().toLowerCase(Locale.ROOT);
        Integer selected = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM player_activities
                WHERE user_id = ? AND activity_slug = ?
                """, Integer.class, userId, activitySlug);
        if (selected == null || selected == 0) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.ACTIVITY_NOT_ON_PROFILE);
        }

        Instant startAt = databasePrecision(request.startAt());
        Instant endAt = databasePrecision(request.endAt());
        Instant now = clock.instant();
        if (!endAt.isAfter(startAt)) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.MATCH_TIME_INVALID);
        }
        if (startAt.isBefore(now.plus(minStartLead))) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.MATCH_START_TOO_SOON);
        }
        if (startAt.isAfter(now.plus(maxStartAhead))) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.MATCH_START_TOO_FAR);
        }
        MatchPlace place = resolvePlace(request);
        lockUsers(userId, userId);
        ensureNoTimeConflict(userId, startAt, endAt);
        UUID id = UUID.randomUUID();
        jdbcTemplate.update("""
                INSERT INTO matches
                    (id, owner_id, activity_slug, title, description, start_at, end_at,
                     max_players, status, created_at, updated_at, city, place, venue_id, format)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', ?, ?, ?, ?, ?, ?)
                """,
                id,
                userId,
                activitySlug,
                request.title().trim(),
                normalize(request.description()),
                timestamp(startAt),
                timestamp(endAt),
                request.maxPlayers(),
                timestamp(now),
                timestamp(now),
                place.city(),
                place.place(),
                place.venueId(),
                normalize(request.format()));
        jdbcTemplate.update("""
                INSERT INTO match_participants (match_id, user_id, joined_at) VALUES (?, ?, ?)
                """, id, userId, timestamp(now));
        return findOwned(id, userId);
    }

    @Transactional
    public MatchInvitationResponse invite(UUID inviterId, UUID matchId, UUID inviteeId) {
        if (inviterId.equals(inviteeId)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.BAD_REQUEST, "Cannot invite yourself");
        }
        List<java.sql.Timestamp> starts = jdbcTemplate.queryForList("""
                SELECT start_at FROM matches WHERE id = ? AND owner_id = ? AND status IN ('OPEN', 'FULL')
                FOR UPDATE
                """, java.sql.Timestamp.class, matchId, inviterId);
        if (starts.isEmpty()) {
            throw notFound();
        }
        Instant startAt = starts.get(0).toInstant();
        Instant now = clock.instant();
        if (!startAt.isAfter(now)) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.MATCH_STARTED, "Match is no longer upcoming");
        }
        lockUsers(inviterId, inviteeId);
        if (!isFriend(inviterId, inviteeId) || blockService.isBlocked(inviterId, inviteeId) || !isVerified(inviteeId)) {
            throw notFound();
        }

        List<MatchInvitationResponse> existing = jdbcTemplate.query("""
                SELECT %s
                FROM match_invitations i
                JOIN matches m ON m.id = i.match_id
                JOIN player_profiles inviter ON inviter.user_id = i.inviter_user_id
                JOIN player_profiles invitee ON invitee.user_id = i.invitee_user_id
                WHERE i.match_id = ? AND i.invitee_user_id = ?
                """.formatted(INVITATION_COLUMNS), this::mapInvitation, matchId, inviteeId);
        if (!existing.isEmpty()) {
            MatchInvitationResponse invitation = existing.get(0);
            if (invitation.status() == MatchInvitationStatus.PENDING
                    || invitation.status() == MatchInvitationStatus.ACCEPTED) {
                return invitation;
            }
            jdbcTemplate.update("""
                    UPDATE match_invitations SET status = 'PENDING', expires_at = ?, updated_at = ?
                    WHERE id = ?
                    """, timestamp(startAt), timestamp(now), invitation.id());
            return findInvitation(invitation.id(), inviterId);
        }

        UUID id = UUID.randomUUID();
        jdbcTemplate.update("""
                INSERT INTO match_invitations
                    (id, match_id, inviter_user_id, invitee_user_id, status, expires_at, created_at, updated_at)
                VALUES (?, ?, ?, ?, 'PENDING', ?, ?, ?)
                """,
                id,
                matchId,
                inviterId,
                inviteeId,
                timestamp(startAt),
                timestamp(now),
                timestamp(now));
        return findInvitation(id, inviterId);
    }

    @Transactional(readOnly = true)
    public List<MatchInvitationResponse> listInvitations(UUID userId) {
        Instant now = clock.instant();
        return jdbcTemplate.query(BlockService.sql("""
                SELECT %s
                FROM match_invitations i
                JOIN matches m ON m.id = i.match_id
                JOIN player_profiles inviter ON inviter.user_id = i.inviter_user_id
                JOIN player_profiles invitee ON invitee.user_id = i.invitee_user_id
                WHERE ((i.invitee_user_id = ? AND i.status = 'PENDING')
                    OR (i.inviter_user_id = ? AND i.status IN ('PENDING', 'ACCEPTED')))
                    AND i.expires_at > ? AND m.start_at > ? AND m.status IN ('OPEN', 'FULL')
                    AND NOT_BLOCKED(i.inviter_user_id, i.invitee_user_id)
                ORDER BY i.created_at DESC
                LIMIT 100
                """.formatted(INVITATION_COLUMNS)),
                (resultSet, rowNumber) -> mapInvitation(resultSet, rowNumber, userId),
                userId,
                userId,
                timestamp(now),
                timestamp(now));
    }

    @Transactional
    public void respondToInvitation(UUID userId, UUID invitationId, boolean accept) {
        MatchInvitationReference reference = findInvitationReference(invitationId, userId, true);
        List<UUID> matchRows = jdbcTemplate.queryForList(
                "SELECT id FROM matches WHERE id = ? FOR UPDATE", UUID.class, reference.matchId());
        if (matchRows.isEmpty()) {
            throw notFound();
        }
        lockUsers(reference.inviterId(), reference.inviteeId());
        List<UUID> locked = jdbcTemplate.queryForList("""
                SELECT id FROM match_invitations
                WHERE id = ? AND invitee_user_id = ? FOR UPDATE
                """, UUID.class, invitationId, userId);
        if (locked.isEmpty()) {
            throw notFound();
        }
        List<InvitationState> rows = jdbcTemplate.query("""
                SELECT i.status, i.expires_at, m.owner_id, m.activity_slug,
                       m.status AS match_status, m.start_at, m.end_at
                FROM match_invitations i
                JOIN matches m ON m.id = i.match_id
                WHERE i.id = ? AND i.invitee_user_id = ?
                """,
                (resultSet, rowNumber) -> new InvitationState(
                        MatchInvitationStatus.valueOf(resultSet.getString("status")),
                        resultSet.getTimestamp("expires_at").toInstant(),
                        resultSet.getObject("owner_id", UUID.class),
                        resultSet.getString("activity_slug"),
                        MatchStatus.valueOf(resultSet.getString("match_status")),
                        resultSet.getTimestamp("start_at").toInstant(),
                        resultSet.getTimestamp("end_at").toInstant()),
                invitationId,
                userId);
        InvitationState invitation = rows.stream().findFirst().orElseThrow(MatchService::notFound);
        if (blockService.isBlocked(invitation.inviterId(), userId)) {
            throw notFound();
        }
        if (invitation.status() != MatchInvitationStatus.PENDING) {
            if (accept && invitation.status() == MatchInvitationStatus.ACCEPTED) {
                return;
            }
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.CONFLICT, "Invitation is no longer pending");
        }
        Instant now = clock.instant();
        if (!invitation.expiresAt().isAfter(now)
                || !invitation.startAt().isAfter(now)
                || (invitation.matchStatus() != MatchStatus.OPEN && invitation.matchStatus() != MatchStatus.FULL)) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.MATCH_STARTED, "Match is no longer available");
        }
        if (!accept) {
            jdbcTemplate.update("""
                    UPDATE match_invitations SET status = 'DECLINED', updated_at = ? WHERE id = ?
                    """, timestamp(now), invitationId);
            return;
        }

        ensureSelectedActivity(userId, invitation.activitySlug());
        if (isParticipant(reference.matchId(), userId) || isWaitlisted(reference.matchId(), userId)) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.CONFLICT, "User already joined or is waitlisted");
        }
        Integer availableCapacity = jdbcTemplate.queryForObject("""
                SELECT m.max_players
                    - (SELECT COUNT(*) FROM match_participants mp WHERE mp.match_id = m.id)
                    - (SELECT COUNT(*) FROM match_waitlist mw
                       WHERE mw.match_id = m.id AND mw.offer_expires_at > ?)
                FROM matches m WHERE m.id = ?
                """, Integer.class, timestamp(now), reference.matchId());
        if (availableCapacity == null || availableCapacity <= 0) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.MATCH_FULL);
        }
        ensureNoTimeConflict(userId, invitation.startAt(), invitation.endAt());
        jdbcTemplate.update("""
                INSERT INTO match_participants (match_id, user_id, joined_at) VALUES (?, ?, ?)
                """, reference.matchId(), userId, timestamp(now));
        jdbcTemplate.update("""
                UPDATE match_invitations SET status = 'ACCEPTED', updated_at = ? WHERE id = ?
                """, timestamp(now), invitationId);
        refreshStatus(reference.matchId());
    }

    @Transactional
    public void cancelInvitation(UUID userId, UUID invitationId) {
        MatchInvitationReference reference = findInvitationReference(invitationId, userId, false);
        List<UUID> matchRows = jdbcTemplate.queryForList(
                "SELECT id FROM matches WHERE id = ? FOR UPDATE", UUID.class, reference.matchId());
        if (matchRows.isEmpty()) {
            throw notFound();
        }
        lockUsers(reference.inviterId(), reference.inviteeId());
        List<UUID> locked = jdbcTemplate.queryForList("""
                SELECT id FROM match_invitations
                WHERE id = ? AND inviter_user_id = ? FOR UPDATE
                """, UUID.class, invitationId, userId);
        if (locked.isEmpty()) {
            throw notFound();
        }
        int updated = jdbcTemplate.update("""
                UPDATE match_invitations SET status = 'CANCELLED', updated_at = ?
                WHERE id = ? AND inviter_user_id = ? AND status = 'PENDING' AND expires_at > ?
                """, timestamp(clock.instant()), invitationId, userId, timestamp(clock.instant()));
        if (updated == 0) {
            throw new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, "Pending match invitation not found");
        }
    }

    @Transactional
    public List<MatchResponse> list(UUID userId, String activitySlug, String query) {
        return list(userId, activitySlug, query, null, null, null, false);
    }

    /**
     * Matches the user can see. {@code city} (case-insensitive), {@code from}/{@code to} (start time, from
     * inclusive, to exclusive) and {@code openOnly} (only OPEN matches that have not started) narrow the list.
     * Ordered by start time; matches that have ended come last.
     */
    @Transactional
    public List<MatchResponse> list(
            UUID userId, String activitySlug, String query, String city, Instant from, Instant to, boolean openOnly) {
        String normalizedCity = normalize(city);
        if (normalizedCity != null && normalizedCity.length() > 60) {
            throw ApiException.invalidField("city", FieldErrorCode.TOO_LONG);
        }
        if (from != null && to != null && !to.isAfter(from)) {
            throw ApiException.invalidField("to", FieldErrorCode.TOO_SHORT);
        }
        expireDueWaitlistOffers();
        String normalizedActivity = activitySlug == null || activitySlug.isBlank()
                ? null : activitySlug.trim().toLowerCase(Locale.ROOT);
        String normalizedQuery = query == null || query.isBlank()
                ? null : query.trim().toLowerCase(Locale.ROOT);
        if (normalizedQuery != null && (normalizedQuery.length() < 2 || normalizedQuery.length() > 50)) {
            throw ApiException.invalidField("q", normalizedQuery.length() < 2 ? FieldErrorCode.TOO_SHORT : FieldErrorCode.TOO_LONG);
        }
        Instant now = clock.instant();
        return jdbcTemplate.query(BlockService.sql("""
                %s
                WHERE (m.owner_id = ? OR (m.status IN ('OPEN', 'FULL') AND m.start_at > ?)
                    OR EXISTS (
                        SELECT 1 FROM match_participants viewer
                        WHERE viewer.match_id = m.id AND viewer.user_id = ?
                    ))
                    AND (m.owner_id = ? OR NOT_BLOCKED(?, m.owner_id))
                    AND (m.owner_id = ? OR EXISTS (
                        SELECT 1 FROM match_participants viewer
                        WHERE viewer.match_id = m.id AND viewer.user_id = ?
                    ) OR p.visibility = 'PUBLIC' OR (
                        p.visibility = 'FRIENDS' AND EXISTS (
                            SELECT 1 FROM friendships f
                            WHERE (f.low_user_id = ? AND f.high_user_id = m.owner_id)
                                OR (f.high_user_id = ? AND f.low_user_id = m.owner_id)
                        )
                    ))
                    AND (CAST(? AS VARCHAR) IS NULL OR m.activity_slug = CAST(? AS VARCHAR))
                    AND (CAST(? AS VARCHAR) IS NULL OR POSITION(? IN LOWER(m.title)) > 0
                         OR POSITION(? IN LOWER(COALESCE(m.description, ''))) > 0)
                    AND (CAST(? AS VARCHAR) IS NULL OR LOWER(m.city) = LOWER(CAST(? AS VARCHAR)))
                    AND (CAST(? AS TIMESTAMP WITH TIME ZONE) IS NULL
                         OR m.start_at >= CAST(? AS TIMESTAMP WITH TIME ZONE))
                    AND (CAST(? AS TIMESTAMP WITH TIME ZONE) IS NULL
                         OR m.start_at < CAST(? AS TIMESTAMP WITH TIME ZONE))
                    AND (? = FALSE OR (m.status = 'OPEN' AND m.start_at > ?))
                ORDER BY CASE WHEN m.end_at <= ? THEN 1 ELSE 0 END, m.start_at, m.created_at
                LIMIT 50
                """.formatted(RESPONSE_SELECT)),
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
                userId,
                userId,
                normalizedActivity,
                normalizedActivity,
                normalizedQuery,
                normalizedQuery,
                normalizedQuery,
                normalizedCity,
                normalizedCity,
                from == null ? null : timestamp(from),
                from == null ? null : timestamp(from),
                to == null ? null : timestamp(to),
                to == null ? null : timestamp(to),
                openOnly,
                timestamp(now),
                timestamp(now));
    }

    @Transactional
    public MatchResponse get(UUID userId, UUID matchId) {
        expireWaitlistOffersForMatch(matchId);
        Instant now = clock.instant();
        List<MatchResponse> rows = jdbcTemplate.query(BlockService.sql("""
                %s
                WHERE m.id = ?
                    AND (m.owner_id = ? OR (m.status IN ('OPEN', 'FULL') AND m.start_at > ?))
                    AND (m.owner_id = ? OR NOT_BLOCKED(?, m.owner_id))
                    AND (m.owner_id = ? OR p.visibility = 'PUBLIC' OR (
                        p.visibility = 'FRIENDS' AND EXISTS (
                            SELECT 1 FROM friendships f
                            WHERE (f.low_user_id = ? AND f.high_user_id = m.owner_id)
                                OR (f.high_user_id = ? AND f.low_user_id = m.owner_id)
                        )
                    ))
                """.formatted(RESPONSE_SELECT)),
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

    /**
     * The roster of a match. The owner sees everyone with attendance. Any other signed-in user who can see the
     * match (or is in it) sees the display name and username of each confirmed player, never attendance, and
     * never a player who is blocked with the viewer or whose profile is private to the viewer.
     */
    @Transactional
    public List<MatchParticipantResponse> participants(UUID viewerId, UUID matchId) {
        boolean owner = isMatchOwner(viewerId, matchId);
        if (!owner && !isParticipant(matchId, viewerId)) {
            get(viewerId, matchId);
        }
        return jdbcTemplate.query(BlockService.sql("""
                SELECT p.user_id, profile.username, profile.display_name, p.joined_at, p.checked_in_at
                FROM match_participants p
                JOIN player_profiles profile ON profile.user_id = p.user_id
                WHERE p.match_id = ?
                    AND (? OR p.user_id = ? OR (
                        NOT_BLOCKED(?, p.user_id)
                        AND (profile.visibility = 'PUBLIC' OR (
                            profile.visibility = 'FRIENDS' AND EXISTS (
                                SELECT 1 FROM friendships f
                                WHERE (f.low_user_id = ? AND f.high_user_id = p.user_id)
                                    OR (f.high_user_id = ? AND f.low_user_id = p.user_id)
                            )
                        ))
                    ))
                ORDER BY p.joined_at, p.user_id
                """), (rs, row) -> new MatchParticipantResponse(
                rs.getObject("user_id", UUID.class),
                rs.getString("username"),
                rs.getString("display_name"),
                rs.getTimestamp("joined_at").toInstant(),
                owner && rs.getTimestamp("checked_in_at") != null
                        ? rs.getTimestamp("checked_in_at").toInstant() : null),
                matchId, owner, viewerId, viewerId, viewerId, viewerId, viewerId);
    }

    @Transactional
    public void checkInParticipant(UUID ownerId, UUID matchId, UUID participantId) {
        List<MatchAttendanceState> matches = jdbcTemplate.query("""
                SELECT start_at, end_at, status
                FROM matches WHERE id = ? AND owner_id = ? FOR UPDATE
                """, (rs, row) -> new MatchAttendanceState(
                rs.getTimestamp("start_at").toInstant(),
                rs.getTimestamp("end_at").toInstant(),
                MatchStatus.valueOf(rs.getString("status"))), matchId, ownerId);
        MatchAttendanceState match = matches.stream().findFirst().orElseThrow(MatchService::notFound);
        Instant now = clock.instant();
        if (match.status() == MatchStatus.CANCELLED || now.isBefore(match.startAt()) || now.isAfter(match.endAt())) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.CONFLICT, "Match is outside its check-in window");
        }
        int updated = jdbcTemplate.update("""
                UPDATE match_participants
                SET checked_in_at = ?, checked_in_by = ?
                WHERE match_id = ? AND user_id = ? AND checked_in_at IS NULL
                """, timestamp(now), ownerId, matchId, participantId);
        if (updated == 0 && !isCheckedIn(matchId, participantId)) {
            throw notFound();
        }
        if (updated == 1) {
            String activity = jdbcTemplate.queryForObject("SELECT activity_slug FROM matches WHERE id = ?", String.class, matchId);
            xpService.awardCheckIn(matchId, participantId, ownerId, activity, now);
        }
    }

    @Transactional
    public CasualMatchResultResponse submitCasualResult(
            UUID userId, UUID matchId, CasualMatchResultRequest request) {
        List<MatchResultState> matches = jdbcTemplate.query("""
                SELECT owner_id, end_at, status
                FROM matches WHERE id = ? FOR UPDATE
                """, (rs, row) -> new MatchResultState(
                rs.getObject("owner_id", UUID.class),
                rs.getTimestamp("end_at").toInstant(),
                MatchStatus.valueOf(rs.getString("status"))), matchId);
        MatchResultState match = matches.stream().findFirst().orElseThrow(MatchService::notFound);
        if (!match.ownerId().equals(userId)) {
            throw notFound();
        }
        if (match.status() == MatchStatus.CANCELLED || match.endAt().isAfter(clock.instant())) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.CONFLICT, "Only completed casual matches can record a result");
        }
        Integer existingResult = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM casual_match_results WHERE match_id = ?", Integer.class, matchId);
        if (existingResult != null && existingResult > 0) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.CONFLICT, "Match result has already been submitted");
        }
        jdbcTemplate.update("""
                INSERT INTO casual_match_results
                    (id, match_id, submitted_by, result_text, submitted_at)
                VALUES (?, ?, ?, ?, ?)
                """, UUID.randomUUID(), matchId, userId, request.resultText().trim(), timestamp(clock.instant()));
        return findCasualResult(matchId);
    }

    @Transactional(readOnly = true)
    public CasualMatchResultResponse casualResult(UUID userId, UUID matchId) {
        Integer canView = jdbcTemplate.queryForObject(BlockService.sql("""
                SELECT COUNT(*)
                FROM matches m
                WHERE m.id = ?
                  AND (m.owner_id = ? OR EXISTS (
                      SELECT 1 FROM match_participants p WHERE p.match_id = m.id AND p.user_id = ?
                  ))
                  AND (m.owner_id = ? OR NOT_BLOCKED(?, m.owner_id))
                """), Integer.class, matchId, userId, userId, userId, userId, userId);
        if (canView == null || canView == 0) {
            throw notFound();
        }
        return findCasualResult(matchId);
    }

    @Transactional
    public MatchResponse join(UUID userId, UUID matchId) {
        MatchResponse match = lockVisibleMatch(userId, matchId);
        ensureSelectedActivity(userId, match.activitySlug());
        if (match.status() != MatchStatus.OPEN || match.availableSpots() == 0) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.MATCH_FULL);
        }
        if (isParticipant(matchId, userId) || isWaitlisted(matchId, userId)) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.CONFLICT, "User already joined or is waitlisted");
        }
        lockUsers(userId, userId);
        ensureNoTimeConflict(userId, match.startAt(), match.endAt());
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
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.CONFLICT, "Waitlist is available only for full matches");
        }
        if (isParticipant(matchId, userId) || isWaitlisted(matchId, userId)) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.CONFLICT, "User already joined or is waitlisted");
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
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.CONFLICT, "Match owner must cancel the match");
        }
        int deleted = jdbcTemplate.update(
                "DELETE FROM match_participants WHERE match_id = ? AND user_id = ?", matchId, userId);
        if (deleted == 0) {
            boolean hadOffer = match.viewerStatus() == MatchViewerStatus.OFFERED;
            int removedFromWaitlist = jdbcTemplate.update(
                    "DELETE FROM match_waitlist WHERE match_id = ? AND user_id = ?", matchId, userId);
            if (removedFromWaitlist == 0) {
                throw new ApiException(HttpStatus.CONFLICT, ErrorCode.CONFLICT, "User is not a match participant");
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
        lockUsers(userId, userId);
        int removed = jdbcTemplate.update("""
                DELETE FROM match_waitlist
                WHERE match_id = ? AND user_id = ? AND offer_expires_at > ?
                """, matchId, userId, timestamp(clock.instant()));
        if (removed == 0) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.CONFLICT, "No active waitlist offer");
        }
        ensureNoTimeConflict(userId, match.startAt(), match.endAt());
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
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.CONFLICT, "No active waitlist offer");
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
        List<UUID> locked = jdbcTemplate.queryForList(BlockService.sql("""
                SELECT m.id FROM matches m
                JOIN player_profiles p ON p.user_id = m.owner_id
                WHERE m.id = ? AND m.status IN ('OPEN', 'FULL') AND m.start_at > ?
                    AND NOT_BLOCKED(?, m.owner_id)
                    AND (m.owner_id = ? OR p.visibility = 'PUBLIC' OR (
                        p.visibility = 'FRIENDS' AND EXISTS (
                            SELECT 1 FROM friendships f
                            WHERE (f.low_user_id = ? AND f.high_user_id = m.owner_id)
                                OR (f.high_user_id = ? AND f.low_user_id = m.owner_id)
                        )
                    ))
                FOR UPDATE
                """), UUID.class, matchId, timestamp(clock.instant()),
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

    private MatchInvitationResponse findInvitation(UUID id, UUID viewerId) {
        List<MatchInvitationResponse> rows = jdbcTemplate.query("""
                SELECT %s
                FROM match_invitations i
                JOIN matches m ON m.id = i.match_id
                JOIN player_profiles inviter ON inviter.user_id = i.inviter_user_id
                JOIN player_profiles invitee ON invitee.user_id = i.invitee_user_id
                WHERE i.id = ?
                """.formatted(INVITATION_COLUMNS),
                (resultSet, rowNumber) -> mapInvitation(resultSet, rowNumber, viewerId),
                id);
        return rows.stream().findFirst().orElseThrow(MatchService::notFound);
    }

    private MatchInvitationReference findInvitationReference(UUID id, UUID userId, boolean invitee) {
        String ownerColumn = invitee ? "invitee_user_id" : "inviter_user_id";
        List<MatchInvitationReference> rows = jdbcTemplate.query("""
                SELECT match_id, inviter_user_id, invitee_user_id
                FROM match_invitations WHERE id = ? AND %s = ?
                """.formatted(ownerColumn),
                (resultSet, rowNumber) -> new MatchInvitationReference(
                        resultSet.getObject("match_id", UUID.class),
                        resultSet.getObject("inviter_user_id", UUID.class),
                        resultSet.getObject("invitee_user_id", UUID.class)),
                id,
                userId);
        return rows.stream().findFirst().orElseThrow(MatchService::notFound);
    }

    private MatchInvitationResponse mapInvitation(java.sql.ResultSet resultSet, int rowNumber)
            throws java.sql.SQLException {
        return mapInvitation(resultSet, rowNumber, null);
    }

    private MatchInvitationResponse mapInvitation(
            java.sql.ResultSet resultSet, int rowNumber, UUID viewerId) throws java.sql.SQLException {
        UUID inviteeId = resultSet.getObject("invitee_user_id", UUID.class);
        return new MatchInvitationResponse(
                resultSet.getObject("id", UUID.class),
                resultSet.getObject("match_id", UUID.class),
                resultSet.getString("match_title"),
                resultSet.getString("activity_slug"),
                resultSet.getObject("inviter_user_id", UUID.class),
                resultSet.getString("inviter_username"),
                inviteeId,
                resultSet.getString("invitee_username"),
                MatchInvitationStatus.valueOf(resultSet.getString("status")),
                viewerId != null && inviteeId.equals(viewerId),
                resultSet.getTimestamp("expires_at").toInstant(),
                resultSet.getTimestamp("created_at").toInstant(),
                resultSet.getTimestamp("updated_at").toInstant());
    }

    private boolean isParticipant(UUID matchId, UUID userId) {
        return exists("SELECT COUNT(*) FROM match_participants WHERE match_id = ? AND user_id = ?", matchId, userId);
    }

    private boolean isMatchOwner(UUID ownerId, UUID matchId) {
        Integer count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM matches WHERE id = ? AND owner_id = ?", Integer.class, matchId, ownerId);
        return count != null && count > 0;
    }

    private boolean isCheckedIn(UUID matchId, UUID participantId) {
        Integer count = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM match_participants
                WHERE match_id = ? AND user_id = ? AND checked_in_at IS NOT NULL
                """, Integer.class, matchId, participantId);
        return count != null && count > 0;
    }

    private void ensureSelectedActivity(UUID userId, String activitySlug) {
        Integer selected = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM player_activities
                WHERE user_id = ? AND activity_slug = ?
                """, Integer.class, userId, activitySlug);
        if (selected == null || selected == 0) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.ACTIVITY_NOT_ON_PROFILE);
        }
    }

    private boolean isWaitlisted(UUID matchId, UUID userId) {
        return exists("SELECT COUNT(*) FROM match_waitlist WHERE match_id = ? AND user_id = ?", matchId, userId);
    }

    private boolean exists(String sql, UUID matchId, UUID userId) {
        Integer count = jdbcTemplate.queryForObject(sql, Integer.class, matchId, userId);
        return count != null && count > 0;
    }

    private boolean isFriend(UUID firstId, UUID secondId) {
        Integer count = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM friendships
                WHERE (low_user_id = ? AND high_user_id = ?)
                    OR (low_user_id = ? AND high_user_id = ?)
                """, Integer.class, firstId, secondId, secondId, firstId);
        return count != null && count > 0;
    }

    private boolean isVerified(UUID userId) {
        Integer count = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM users WHERE id = ? AND email_verified = TRUE
                """, Integer.class, userId);
        return count != null && count > 0;
    }

    private void ensureNoTimeConflict(UUID userId, Instant startAt, Instant endAt) {
        Integer conflicts = jdbcTemplate.queryForObject("""
                SELECT COUNT(*)
                FROM match_participants p
                JOIN matches existing ON existing.id = p.match_id
                WHERE p.user_id = ?
                  AND existing.status <> 'CANCELLED'
                  AND existing.start_at < ?
                  AND existing.end_at > ?
                """, Integer.class, userId, timestamp(endAt), timestamp(startAt));
        if (conflicts != null && conflicts > 0) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.MATCH_TIME_CONFLICT);
        }
    }

    private void lockUsers(UUID firstId, UUID secondId) {
        UUID low = firstId.compareTo(secondId) < 0 ? firstId : secondId;
        UUID high = firstId.compareTo(secondId) < 0 ? secondId : firstId;
        jdbcTemplate.queryForList("SELECT id FROM users WHERE id = ? FOR UPDATE", UUID.class, low);
        jdbcTemplate.queryForList("SELECT id FROM users WHERE id = ? FOR UPDATE", UUID.class, high);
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
        List<UUID> rows = jdbcTemplate.queryForList(BlockService.sql("""
                SELECT w.user_id
                FROM match_waitlist w
                JOIN matches m ON m.id = w.match_id
                WHERE w.match_id = ?
                    AND EXISTS (
                        SELECT 1 FROM player_activities pa
                        WHERE pa.user_id = w.user_id AND pa.activity_slug = m.activity_slug
                    )
                    AND NOT_BLOCKED(w.user_id, m.owner_id)
                    AND w.offer_expires_at IS NULL
                ORDER BY w.created_at, w.user_id LIMIT 1
                """), UUID.class, matchId);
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
                resultSet.getString("result_text"),
                resultSet.getTimestamp("result_submitted_at") == null
                        ? null
                        : resultSet.getTimestamp("result_submitted_at").toInstant(),
                resultSet.getTimestamp("created_at").toInstant(),
                resultSet.getString("city"),
                resultSet.getString("place"),
                resultSet.getObject("venue_id", UUID.class),
                resultSet.getString("format"));
    }

    private CasualMatchResultResponse findCasualResult(UUID matchId) {
        List<CasualMatchResultResponse> results = jdbcTemplate.query("""
                SELECT match_id, result_text, submitted_by, submitted_at
                FROM casual_match_results WHERE match_id = ?
                """, (rs, row) -> new CasualMatchResultResponse(
                rs.getObject("match_id", UUID.class),
                rs.getString("result_text"),
                rs.getObject("submitted_by", UUID.class),
                rs.getTimestamp("submitted_at").toInstant()), matchId);
        return results.stream().findFirst().orElseThrow(MatchService::notFound);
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

    private static Instant databasePrecision(Instant value) {
        return value.truncatedTo(ChronoUnit.MICROS);
    }

    private static ApiException notFound() {
        return new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, "Match not found");
    }

    private record MatchInvitationReference(UUID matchId, UUID inviterId, UUID inviteeId) {
    }

    private record MatchResultState(UUID ownerId, Instant endAt, MatchStatus status) {}

    private record MatchAttendanceState(Instant startAt, Instant endAt, MatchStatus status) {}

    private record InvitationState(
            MatchInvitationStatus status,
            Instant expiresAt,
            UUID inviterId,
            String activitySlug,
            MatchStatus matchStatus,
            Instant startAt,
            Instant endAt) {
    }
}
