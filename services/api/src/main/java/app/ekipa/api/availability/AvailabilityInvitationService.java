package app.ekipa.api.availability;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AvailabilityInvitationService {
    private static final String COLUMNS = """
            i.id, i.availability_id, i.inviter_user_id,
            owner.username AS owner_username, owner.display_name AS owner_display_name,
            i.invitee_user_id, invitee.username AS invitee_username, invitee.display_name AS invitee_display_name,
            a.activity_slug, a.mode, a.message, i.status, a.expires_at, i.created_at, i.updated_at
            """;

    private final JdbcTemplate jdbcTemplate;
    private final Clock clock;

    public AvailabilityInvitationService(JdbcTemplate jdbcTemplate, Clock clock) {
        this.jdbcTemplate = jdbcTemplate;
        this.clock = clock;
    }

    @Transactional
    public AvailabilityInvitationResponse invite(UUID ownerId, UUID availabilityId, UUID inviteeId) {
        if (ownerId.equals(inviteeId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cannot invite yourself");
        }
        List<UUID> postIds = jdbcTemplate.queryForList("""
                SELECT id FROM availability_posts
                WHERE id = ? AND user_id = ? FOR UPDATE
                """, UUID.class, availabilityId, ownerId);
        if (postIds.isEmpty()) {
            throw notFound();
        }
        lockUsers(ownerId, inviteeId);
        Instant now = clock.instant();
        List<AvailabilityStatus> postStatuses = jdbcTemplate.query("""
                SELECT CASE
                    WHEN status = 'OPEN' AND expires_at > ? THEN 'OPEN'
                    WHEN expires_at <= ? THEN 'EXPIRED'
                    ELSE status
                END AS effective_status
                FROM availability_posts WHERE id = ?
                """,
                (resultSet, rowNumber) -> AvailabilityStatus.valueOf(resultSet.getString("effective_status")),
                java.sql.Timestamp.from(now),
                java.sql.Timestamp.from(now),
                availabilityId);
        if (postStatuses.isEmpty() || postStatuses.get(0) != AvailabilityStatus.OPEN) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Availability post is not active");
        }
        if (!isFriend(ownerId, inviteeId) || isBlocked(ownerId, inviteeId) || !isVerified(inviteeId)) {
            throw notFound();
        }

        List<AvailabilityInvitationResponse> existing = jdbcTemplate.query("""
                SELECT %s
                FROM availability_invitations i
                JOIN availability_posts a ON a.id = i.availability_id
                JOIN player_profiles owner ON owner.user_id = i.inviter_user_id
                JOIN player_profiles invitee ON invitee.user_id = i.invitee_user_id
                WHERE i.availability_id = ? AND i.invitee_user_id = ?
                """.formatted(COLUMNS), this::mapResponse, availabilityId, inviteeId);
        if (!existing.isEmpty()) {
            AvailabilityInvitationResponse invitation = existing.get(0);
            if (invitation.status() == AvailabilityInvitationStatus.PENDING
                    || invitation.status() == AvailabilityInvitationStatus.ACCEPTED) {
                return invitation;
            }
            jdbcTemplate.update("""
                    UPDATE availability_invitations SET status = 'PENDING', updated_at = ?
                    WHERE id = ?
                    """, java.sql.Timestamp.from(now), invitation.id());
            return findById(invitation.id(), ownerId);
        }

        UUID id = UUID.randomUUID();
        jdbcTemplate.update("""
                INSERT INTO availability_invitations
                    (id, availability_id, inviter_user_id, invitee_user_id, status, created_at, updated_at)
                VALUES (?, ?, ?, ?, 'PENDING', ?, ?)
                """,
                id,
                availabilityId,
                ownerId,
                inviteeId,
                java.sql.Timestamp.from(now),
                java.sql.Timestamp.from(now));
        return findById(id, ownerId);
    }

    @Transactional(readOnly = true)
    public List<AvailabilityInvitationResponse> list(UUID userId) {
        return jdbcTemplate.query("""
                SELECT %s
                FROM availability_invitations i
                JOIN availability_posts a ON a.id = i.availability_id
                JOIN player_profiles owner ON owner.user_id = i.inviter_user_id
                JOIN player_profiles invitee ON invitee.user_id = i.invitee_user_id
                WHERE (i.inviter_user_id = ? OR i.invitee_user_id = ?)
                    AND (i.status = 'PENDING' OR (i.status = 'ACCEPTED' AND i.inviter_user_id = ?))
                    AND a.status = 'OPEN' AND a.expires_at > ?
                    AND NOT EXISTS (
                        SELECT 1 FROM user_blocks b
                        WHERE (b.blocker_user_id = ? AND b.blocked_user_id = i.inviter_user_id)
                            OR (b.blocker_user_id = i.inviter_user_id AND b.blocked_user_id = ?)
                    )
                    AND NOT EXISTS (
                        SELECT 1 FROM user_blocks b
                        WHERE (b.blocker_user_id = ? AND b.blocked_user_id = i.invitee_user_id)
                            OR (b.blocker_user_id = i.invitee_user_id AND b.blocked_user_id = ?)
                    )
                ORDER BY i.created_at DESC
                LIMIT 100
                """.formatted(COLUMNS),
                (resultSet, rowNumber) -> mapResponse(resultSet, rowNumber, userId),
                userId,
                userId,
                userId,
                java.sql.Timestamp.from(clock.instant()),
                userId,
                userId,
                userId,
                userId);
    }

    @Transactional
    public void respond(UUID userId, UUID invitationId, boolean accept) {
        InvitationReference reference = findReference(invitationId, userId, true);
        lockAvailability(reference.availabilityId());
        lockUsers(reference.inviterId(), reference.inviteeId());
        List<UUID> locked = jdbcTemplate.queryForList("""
                SELECT id FROM availability_invitations
                WHERE id = ? AND invitee_user_id = ? FOR UPDATE
                """, UUID.class, invitationId, userId);
        if (locked.isEmpty()) {
            throw notFound();
        }
        List<InvitationRecord> invitations = jdbcTemplate.query("""
                SELECT i.availability_id, i.inviter_user_id, i.invitee_user_id, i.status,
                       a.status AS post_status, a.expires_at
                FROM availability_invitations i
                JOIN availability_posts a ON a.id = i.availability_id
                WHERE i.id = ? AND i.invitee_user_id = ?
                """,
                (resultSet, rowNumber) -> new InvitationRecord(
                        resultSet.getObject("availability_id", UUID.class),
                        resultSet.getObject("inviter_user_id", UUID.class),
                        resultSet.getObject("invitee_user_id", UUID.class),
                        AvailabilityInvitationStatus.valueOf(resultSet.getString("status")),
                        AvailabilityStatus.valueOf(resultSet.getString("post_status")),
                        resultSet.getTimestamp("expires_at").toInstant()),
                invitationId,
                userId);
        InvitationRecord invitation = invitations.stream().findFirst().orElseThrow(AvailabilityInvitationService::notFound);
        if (invitation.status() != AvailabilityInvitationStatus.PENDING) {
            if (accept && invitation.status() == AvailabilityInvitationStatus.ACCEPTED) {
                return;
            }
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Invitation is no longer pending");
        }
        Instant now = clock.instant();
        if (invitation.postStatus() != AvailabilityStatus.OPEN || !invitation.expiresAt().isAfter(now)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Availability post is no longer active");
        }
        if (isBlocked(invitation.inviterId(), invitation.inviteeId())) {
            throw notFound();
        }
        jdbcTemplate.update("""
                UPDATE availability_invitations SET status = ?, updated_at = ? WHERE id = ?
                """,
                (accept ? AvailabilityInvitationStatus.ACCEPTED : AvailabilityInvitationStatus.DECLINED).name(),
                java.sql.Timestamp.from(now),
                invitationId);
    }

    @Transactional
    public void cancel(UUID userId, UUID invitationId) {
        InvitationReference reference = findReference(invitationId, userId, false);
        lockAvailability(reference.availabilityId());
        lockUsers(reference.inviterId(), reference.inviteeId());
        List<UUID> locked = jdbcTemplate.queryForList("""
                SELECT id FROM availability_invitations
                WHERE id = ? AND inviter_user_id = ? FOR UPDATE
                """, UUID.class, invitationId, userId);
        if (locked.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Pending invitation not found");
        }
        Instant now = clock.instant();
        int updated = jdbcTemplate.update("""
                UPDATE availability_invitations SET status = 'CANCELLED', updated_at = ?
                WHERE id = ? AND inviter_user_id = ? AND status = 'PENDING'
                """, java.sql.Timestamp.from(now), invitationId, userId);
        if (updated == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Pending invitation not found");
        }
    }

    @Transactional
    public void cancelForAvailability(UUID availabilityId, Instant now) {
        jdbcTemplate.update("""
                UPDATE availability_invitations SET status = 'CANCELLED', updated_at = ?
                WHERE availability_id = ? AND status = 'PENDING'
                """, java.sql.Timestamp.from(now), availabilityId);
    }

    private AvailabilityInvitationResponse findById(UUID id, UUID viewerId) {
        List<AvailabilityInvitationResponse> rows = jdbcTemplate.query("""
                SELECT %s FROM availability_invitations i
                JOIN availability_posts a ON a.id = i.availability_id
                JOIN player_profiles owner ON owner.user_id = i.inviter_user_id
                JOIN player_profiles invitee ON invitee.user_id = i.invitee_user_id
                WHERE i.id = ?
                """.formatted(COLUMNS),
                (resultSet, rowNumber) -> mapResponse(resultSet, rowNumber, viewerId),
                id);
        return rows.stream().findFirst().orElseThrow(AvailabilityInvitationService::notFound);
    }

    private InvitationReference findReference(UUID invitationId, UUID userId, boolean invitee) {
        String ownerColumn = invitee ? "invitee_user_id" : "inviter_user_id";
        List<InvitationReference> references = jdbcTemplate.query("""
                SELECT availability_id, inviter_user_id, invitee_user_id
                FROM availability_invitations WHERE id = ? AND %s = ?
                """.formatted(ownerColumn),
                (resultSet, rowNumber) -> new InvitationReference(
                        resultSet.getObject("availability_id", UUID.class),
                        resultSet.getObject("inviter_user_id", UUID.class),
                        resultSet.getObject("invitee_user_id", UUID.class)),
                invitationId,
                userId);
        return references.stream().findFirst().orElseThrow(AvailabilityInvitationService::notFound);
    }

    private void lockAvailability(UUID availabilityId) {
        List<UUID> posts = jdbcTemplate.queryForList("""
                SELECT id FROM availability_posts WHERE id = ? FOR UPDATE
                """, UUID.class, availabilityId);
        if (posts.isEmpty()) {
            throw notFound();
        }
    }

    private AvailabilityInvitationResponse mapResponse(java.sql.ResultSet resultSet, int rowNumber)
            throws java.sql.SQLException {
        return mapResponse(resultSet, rowNumber, null);
    }

    private AvailabilityInvitationResponse mapResponse(
            java.sql.ResultSet resultSet, int rowNumber, UUID viewerId) throws java.sql.SQLException {
        UUID inviteeId = resultSet.getObject("invitee_user_id", UUID.class);
        return new AvailabilityInvitationResponse(
                resultSet.getObject("id", UUID.class),
                resultSet.getObject("availability_id", UUID.class),
                resultSet.getObject("inviter_user_id", UUID.class),
                resultSet.getString("owner_username"),
                resultSet.getString("owner_display_name"),
                inviteeId,
                resultSet.getString("invitee_username"),
                resultSet.getString("invitee_display_name"),
                resultSet.getString("activity_slug"),
                AvailabilityMode.valueOf(resultSet.getString("mode")),
                resultSet.getString("message"),
                AvailabilityInvitationStatus.valueOf(resultSet.getString("status")),
                viewerId != null && inviteeId.equals(viewerId),
                resultSet.getTimestamp("expires_at").toInstant(),
                resultSet.getTimestamp("created_at").toInstant(),
                resultSet.getTimestamp("updated_at").toInstant());
    }

    private boolean isFriend(UUID firstId, UUID secondId) {
        Integer count = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM friendships
                WHERE (low_user_id = ? AND high_user_id = ?)
                    OR (low_user_id = ? AND high_user_id = ?)
                """, Integer.class, firstId, secondId, secondId, firstId);
        return count != null && count > 0;
    }

    private boolean isBlocked(UUID firstId, UUID secondId) {
        Integer count = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM user_blocks
                WHERE (blocker_user_id = ? AND blocked_user_id = ?)
                    OR (blocker_user_id = ? AND blocked_user_id = ?)
                """, Integer.class, firstId, secondId, secondId, firstId);
        return count != null && count > 0;
    }

    private boolean isVerified(UUID userId) {
        Integer count = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM users WHERE id = ? AND email_verified = TRUE
                """, Integer.class, userId);
        return count != null && count > 0;
    }

    private void lockUsers(UUID firstId, UUID secondId) {
        UUID low = firstId.compareTo(secondId) < 0 ? firstId : secondId;
        UUID high = firstId.compareTo(secondId) < 0 ? secondId : firstId;
        jdbcTemplate.queryForList("SELECT id FROM users WHERE id = ? FOR UPDATE", UUID.class, low);
        jdbcTemplate.queryForList("SELECT id FROM users WHERE id = ? FOR UPDATE", UUID.class, high);
    }

    private static ResponseStatusException notFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Availability invitation not found");
    }

    private record InvitationRecord(
            UUID availabilityId,
            UUID inviterId,
            UUID inviteeId,
            AvailabilityInvitationStatus status,
            AvailabilityStatus postStatus,
            Instant expiresAt) {
    }

    private record InvitationReference(UUID availabilityId, UUID inviterId, UUID inviteeId) {
    }
}
