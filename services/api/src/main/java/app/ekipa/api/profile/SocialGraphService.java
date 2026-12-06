package app.ekipa.api.profile;

import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import app.ekipa.api.block.BlockService;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class SocialGraphService {
    private final app.ekipa.api.notification.NotificationService notifications;
    private final JdbcTemplate jdbcTemplate;
    private final BlockService blockService;
    private final Clock clock;

    public SocialGraphService(JdbcTemplate jdbcTemplate, BlockService blockService, Clock clock, app.ekipa.api.notification.NotificationService notifications) {
        this.notifications = notifications;
        this.jdbcTemplate = jdbcTemplate;
        this.blockService = blockService;
        this.clock = clock;
    }

    @Transactional
    public FriendRequestResponse sendRequest(UUID requesterId, UUID recipientId) {
        lockPair(requesterId, recipientId);
        SocialUserResponse recipient = getRequestableUser(recipientId);
        if (blockService.isBlocked(requesterId, recipientId)) {
            throw notFound();
        }
        Pair pair = pair(requesterId, recipientId);
        if (isFriend(pair)) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.CONFLICT, "Already friends");
        }

        Boolean open = jdbcTemplate.queryForObject(
                "SELECT friend_requests_open FROM player_profiles WHERE user_id = ?", Boolean.class, recipientId);
        Integer theirRequest = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM friend_requests WHERE low_user_id = ? AND high_user_id = ? AND status = 'PENDING' AND requester_user_id = ?",
                Integer.class, pair.low(), pair.high(), recipientId);
        if (open != null && !open && (theirRequest == null || theirRequest == 0)) {
            throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.FRIEND_REQUESTS_CLOSED);
        }

        List<RequestRecord> rows = jdbcTemplate.query("""
                SELECT id, requester_user_id, recipient_user_id, status, updated_at
                FROM friend_requests WHERE low_user_id = ? AND high_user_id = ?
                """,
                (resultSet, rowNumber) -> new RequestRecord(
                        resultSet.getObject("id", UUID.class),
                        resultSet.getObject("requester_user_id", UUID.class),
                        resultSet.getObject("recipient_user_id", UUID.class),
                        resultSet.getString("status"),
                        resultSet.getTimestamp("updated_at").toInstant()),
                pair.low(), pair.high());
        Instant now = clock.instant();
        if (!rows.isEmpty()) {
            RequestRecord existing = rows.get(0);
            if (existing.status().equals("PENDING")) {
                if (existing.requesterId().equals(requesterId)) {
                    return response(recipient, existing.status(), false, existing.updatedAt());
                }
                throw new ApiException(HttpStatus.CONFLICT, ErrorCode.CONFLICT, "A request is already pending");
            }
            if (existing.status().equals("ACCEPTED")) {
                throw new ApiException(HttpStatus.CONFLICT, ErrorCode.CONFLICT, "Already friends");
            }
            jdbcTemplate.update("""
                    UPDATE friend_requests
                    SET requester_user_id = ?, recipient_user_id = ?, status = 'PENDING',
                        created_at = ?, updated_at = ?
                    WHERE id = ?
                    """,
                    requesterId, recipientId, Timestamp.from(now), Timestamp.from(now), existing.id());
            notifications.notify(recipientId, "FRIEND_REQUEST", "SOCIAL", displayName(requesterId), "player:" + requesterId, "FR:" + requesterId);
            return response(recipient, "PENDING", false, now);
        }

        jdbcTemplate.update("""
                INSERT INTO friend_requests
                    (id, low_user_id, high_user_id, requester_user_id, recipient_user_id,
                     status, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, 'PENDING', ?, ?)
                """,
                UUID.randomUUID(),
                pair.low(),
                pair.high(),
                requesterId,
                recipientId,
                Timestamp.from(now),
                Timestamp.from(now));
        notifications.notify(recipientId, "FRIEND_REQUEST", "SOCIAL", displayName(requesterId), "player:" + requesterId, "FR:" + requesterId);
        return response(recipient, "PENDING", false, now);
    }

    @Transactional(readOnly = true)
    public List<FriendRequestResponse> listRequests(UUID userId) {
        return jdbcTemplate.query("""
                SELECT CASE WHEN r.requester_user_id = ? THEN r.recipient_user_id
                            ELSE r.requester_user_id END AS other_user_id,
                       p.username, p.display_name, r.status, r.requester_user_id, r.updated_at
                FROM friend_requests r
                JOIN player_profiles p ON p.user_id = CASE
                    WHEN r.requester_user_id = ? THEN r.recipient_user_id
                    ELSE r.requester_user_id END
                WHERE r.status = 'PENDING'
                    AND (r.requester_user_id = ? OR r.recipient_user_id = ?)
                ORDER BY r.updated_at DESC, LOWER(p.username)
                """,
                (resultSet, rowNumber) -> new FriendRequestResponse(
                        resultSet.getObject("other_user_id", UUID.class),
                        resultSet.getString("username"),
                        resultSet.getString("display_name"),
                        resultSet.getString("status"),
                        !resultSet.getObject("requester_user_id", UUID.class).equals(userId),
                        resultSet.getTimestamp("updated_at").toInstant()),
                userId, userId, userId, userId);
    }

    @Transactional
    public void acceptRequest(UUID userId, UUID requesterId) {
        lockPair(userId, requesterId);
        if (blockService.isBlocked(userId, requesterId)) {
            throw notFound();
        }
        Pair pair = pair(userId, requesterId);
        if (isFriend(pair)) {
            return;
        }
        int updated = jdbcTemplate.update("""
                UPDATE friend_requests SET status = 'ACCEPTED', updated_at = ?
                WHERE low_user_id = ? AND high_user_id = ?
                    AND requester_user_id = ? AND recipient_user_id = ? AND status = 'PENDING'
                """,
                Timestamp.from(clock.instant()),
                pair.low(),
                pair.high(),
                requesterId,
                userId);
        if (updated != 1) {
            throw notFound();
        }
        jdbcTemplate.update("""
                INSERT INTO friendships (low_user_id, high_user_id, created_at)
                VALUES (?, ?, ?)
                """, pair.low(), pair.high(), Timestamp.from(clock.instant()));
        notifications.notify(requesterId, "FRIEND_ACCEPTED", "SOCIAL", displayName(userId), "player:" + userId, "FA:" + userId);
    }

    private String displayName(UUID userId) {
        return jdbcTemplate.queryForObject("SELECT display_name FROM player_profiles WHERE user_id = ?", String.class, userId);
    }

    @Transactional
    public void declineRequest(UUID userId, UUID requesterId) {
        lockPair(userId, requesterId);
        Pair pair = pair(userId, requesterId);
        int updated = jdbcTemplate.update("""
                UPDATE friend_requests SET status = 'DECLINED', updated_at = ?
                WHERE low_user_id = ? AND high_user_id = ?
                    AND requester_user_id = ? AND recipient_user_id = ? AND status = 'PENDING'
                """,
                Timestamp.from(clock.instant()),
                pair.low(),
                pair.high(),
                requesterId,
                userId);
        if (updated != 1) {
            throw notFound();
        }
    }

    @Transactional
    public void cancelRequest(UUID userId, UUID recipientId) {
        lockPair(userId, recipientId);
        Pair pair = pair(userId, recipientId);
        int updated = jdbcTemplate.update("""
                UPDATE friend_requests SET status = 'CANCELLED', updated_at = ?
                WHERE low_user_id = ? AND high_user_id = ?
                    AND requester_user_id = ? AND recipient_user_id = ? AND status = 'PENDING'
                """,
                Timestamp.from(clock.instant()),
                pair.low(),
                pair.high(),
                userId,
                recipientId);
        if (updated != 1) {
            throw notFound();
        }
    }

    @Transactional(readOnly = true)
    public List<SocialUserResponse> listFriends(UUID userId) {
        return jdbcTemplate.query("""
                SELECT p.user_id, p.username, p.display_name
                FROM friendships f
                JOIN player_profiles p ON p.user_id = CASE
                    WHEN f.low_user_id = ? THEN f.high_user_id ELSE f.low_user_id END
                WHERE f.low_user_id = ? OR f.high_user_id = ?
                ORDER BY LOWER(p.username)
                """,
                (resultSet, rowNumber) -> new SocialUserResponse(
                        resultSet.getObject("user_id", UUID.class),
                        resultSet.getString("username"),
                        resultSet.getString("display_name")),
                userId, userId, userId);
    }

    @Transactional
    public void unfriend(UUID userId, UUID friendId) {
        lockPair(userId, friendId);
        Pair pair = pair(userId, friendId);
        int removed = jdbcTemplate.update(
                "DELETE FROM friendships WHERE low_user_id = ? AND high_user_id = ?",
                pair.low(), pair.high());
        if (removed > 0) {
            jdbcTemplate.update("""
                UPDATE friend_requests SET status = 'CANCELLED', updated_at = ?
                WHERE low_user_id = ? AND high_user_id = ? AND status = 'ACCEPTED'
                """,
                    Timestamp.from(clock.instant()), pair.low(), pair.high());
        }
    }

    @Transactional
    public void block(UUID blockerId, UUID blockedId) {
        lockPair(blockerId, blockedId);
        getVerifiedUser(blockedId);
        Pair pair = pair(blockerId, blockedId);
        Instant now = clock.instant();
        Integer existingBlock = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM user_blocks
                WHERE blocker_user_id = ? AND blocked_user_id = ?
                """, Integer.class, blockerId, blockedId);
        if (existingBlock == null || existingBlock == 0) {
            jdbcTemplate.update("""
                    INSERT INTO user_blocks (blocker_user_id, blocked_user_id, created_at)
                    VALUES (?, ?, ?)
                    """, blockerId, blockedId, Timestamp.from(now));
        }
        jdbcTemplate.update(
                "DELETE FROM friendships WHERE low_user_id = ? AND high_user_id = ?",
                pair.low(), pair.high());
        jdbcTemplate.update("""
                UPDATE friend_requests SET status = 'CANCELLED', updated_at = ?
                WHERE low_user_id = ? AND high_user_id = ? AND status IN ('PENDING', 'ACCEPTED')
                """,
                Timestamp.from(now), pair.low(), pair.high());
    }

    @Transactional(readOnly = true)
    public List<SocialUserResponse> listBlocks(UUID blockerId) {
        return jdbcTemplate.query("""
                SELECT p.user_id, p.username, p.display_name
                FROM user_blocks b
                JOIN player_profiles p ON p.user_id = b.blocked_user_id
                WHERE b.blocker_user_id = ?
                ORDER BY LOWER(p.username)
                """,
                (resultSet, rowNumber) -> new SocialUserResponse(
                        resultSet.getObject("user_id", UUID.class),
                        resultSet.getString("username"),
                        resultSet.getString("display_name")),
                blockerId);
    }

    @Transactional
    public void unblock(UUID blockerId, UUID blockedId) {
        jdbcTemplate.update(
                "DELETE FROM user_blocks WHERE blocker_user_id = ? AND blocked_user_id = ?",
                blockerId,
                blockedId);
    }

    private boolean isFriend(Pair pair) {
        Integer count = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM friendships WHERE low_user_id = ? AND high_user_id = ?
                """, Integer.class, pair.low(), pair.high());
        return count != null && count > 0;
    }

    private SocialUserResponse getVerifiedUser(UUID userId) {
        List<SocialUserResponse> users = jdbcTemplate.query("""
                SELECT p.user_id, p.username, p.display_name
                FROM player_profiles p JOIN users u ON u.id = p.user_id
                WHERE p.user_id = ? AND u.email_verified = TRUE
                """,
                (resultSet, rowNumber) -> new SocialUserResponse(
                        resultSet.getObject("user_id", UUID.class),
                        resultSet.getString("username"),
                        resultSet.getString("display_name")),
                userId);
        return users.stream().findFirst().orElseThrow(SocialGraphService::notFound);
    }

    private SocialUserResponse getRequestableUser(UUID userId) {
        List<SocialUserResponse> users = jdbcTemplate.query("""
                SELECT p.user_id, p.username, p.display_name
                FROM player_profiles p JOIN users u ON u.id = p.user_id
                WHERE p.user_id = ? AND u.email_verified = TRUE AND p.visibility = 'PUBLIC'
                """,
                (resultSet, rowNumber) -> new SocialUserResponse(
                        resultSet.getObject("user_id", UUID.class),
                        resultSet.getString("username"),
                        resultSet.getString("display_name")),
                userId);
        return users.stream().findFirst().orElseThrow(SocialGraphService::notFound);
    }

    private void lockPair(UUID firstId, UUID secondId) {
        if (firstId.equals(secondId)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.BAD_REQUEST, "Cannot create a relationship with yourself");
        }
        Pair pair = pair(firstId, secondId);
        List<UUID> locked = jdbcTemplate.queryForList("""
                SELECT id FROM users WHERE id IN (?, ?) ORDER BY id FOR UPDATE
                """, UUID.class, pair.low(), pair.high());
        if (locked.size() != 2) {
            throw notFound();
        }
    }

    private static Pair pair(UUID first, UUID second) {
        return first.compareTo(second) < 0 ? new Pair(first, second) : new Pair(second, first);
    }

    private static FriendRequestResponse response(
            SocialUserResponse user,
            String status,
            boolean incoming,
            Instant updatedAt) {
        return new FriendRequestResponse(
                user.id(), user.username(), user.displayName(), status, incoming, updatedAt);
    }

    private static ApiException notFound() {
        return new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, "User not found");
    }

    private record Pair(UUID low, UUID high) {
    }

    private record RequestRecord(
            UUID id,
            UUID requesterId,
            UUID recipientId,
            String status,
            Instant updatedAt) {
    }
}
