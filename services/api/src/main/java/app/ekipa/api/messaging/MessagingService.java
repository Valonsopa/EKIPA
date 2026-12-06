package app.ekipa.api.messaging;

import app.ekipa.api.block.BlockService;
import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import app.ekipa.api.error.FieldErrorCode;
import app.ekipa.api.messaging.MessagingModels.ConversationResponse;
import app.ekipa.api.messaging.MessagingModels.MessageResponse;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Messaging (T18). Access is derived on every read, send and subscribe from the live friendship, match and team
 * tables plus blocks: direct needs an accepted friendship, match needs organiser or joined player, team needs an active member.
 * A conversation the caller may not use answers 404, like a missing one. Messages from players blocked with the
 * viewer are filtered out of group conversations.
 */
@Service
public class MessagingService {
    public static final int PAGE = 50;

    private final JdbcTemplate jdbc;
    private final Clock clock;
    private final BlockService blocks;
    private final MessageEvents events;

    public MessagingService(JdbcTemplate jdbc, Clock clock, BlockService blocks, MessageEvents events) {
        this.jdbc = jdbc;
        this.clock = clock;
        this.blocks = blocks;
        this.events = events;
    }

    private record Conv(UUID id, String kind, UUID low, UUID high, UUID matchId, UUID teamId) {
    }

    /** True when {@code userId} may use the conversation right now. The single authorisation rule for REST and WebSocket. */
    @Transactional(readOnly = true)
    public boolean canAccess(UUID userId, UUID conversationId) {
        return find(conversationId).map(c -> allowed(userId, c)).orElse(false);
    }

    private java.util.Optional<Conv> find(UUID id) {
        return jdbc.query("SELECT id, kind, direct_low, direct_high, match_id, team_id FROM conversations WHERE id = ?",
                (rs, i) -> new Conv(rs.getObject("id", UUID.class), rs.getString("kind"), rs.getObject("direct_low", UUID.class),
                        rs.getObject("direct_high", UUID.class), rs.getObject("match_id", UUID.class), rs.getObject("team_id", UUID.class)), id)
                .stream().findFirst();
    }

    private boolean allowed(UUID user, Conv c) {
        Integer active = jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE id = ? AND deleted_at IS NULL", Integer.class, user);
        if (active == null || active == 0) {
            return false;
        }
        return switch (c.kind()) {
            case "DIRECT" -> {
                if (!user.equals(c.low()) && !user.equals(c.high())) {
                    yield false;
                }
                UUID other = user.equals(c.low()) ? c.high() : c.low();
                Integer friends = jdbc.queryForObject(
                        "SELECT COUNT(*) FROM friendships WHERE low_user_id = ? AND high_user_id = ?", Integer.class, c.low(), c.high());
                yield friends != null && friends > 0 && !blocks.isBlocked(user, other);
            }
            case "MATCH" -> {
                Integer n = jdbc.queryForObject("""
                        SELECT COUNT(*) FROM match_participants mp JOIN matches m ON m.id = mp.match_id
                        WHERE mp.match_id = ? AND mp.user_id = ? AND m.status <> 'CANCELLED'
                        """, Integer.class, c.matchId(), user);
                yield n != null && n > 0;
            }
            case "TEAM" -> {
                Integer n = jdbc.queryForObject(
                        "SELECT COUNT(*) FROM official_team_memberships WHERE team_id = ? AND user_id = ?", Integer.class, c.teamId(), user);
                yield n != null && n > 0;
            }
            default -> false;
        };
    }

    private Conv require(UUID user, UUID conversationId) {
        Conv c = find(conversationId).orElseThrow(MessagingService::notFound);
        if (!allowed(user, c)) {
            throw notFound();
        }
        return c;
    }

    /** Opens (or returns) the one conversation for a friend pair, a match or a team, after checking the caller may. */
    @Transactional
    public ConversationResponse open(UUID user, MessagingModels.OpenRequest r) {
        UUID id;
        switch (r.kind()) {
            case "DIRECT" -> {
                if (r.userId() == null || r.userId().equals(user)) {
                    throw ApiException.invalidField("userId", FieldErrorCode.INVALID);
                }
                UUID low = user.compareTo(r.userId()) < 0 ? user : r.userId();
                UUID high = user.compareTo(r.userId()) < 0 ? r.userId() : user;
                Conv probe = new Conv(null, "DIRECT", low, high, null, null);
                if (!allowed(user, probe)) {
                    throw notFound();
                }
                // Lock both players' rows in a fixed order so two opens of the same pair run one after the other.
                jdbc.queryForList("SELECT user_id FROM player_profiles WHERE user_id IN (?, ?) ORDER BY user_id FOR UPDATE", UUID.class, low, high);
                id = existing("direct_low = ? AND direct_high = ?", low, high);
                if (id == null) {
                    id = create("DIRECT", low, high, null, null);
                }
            }
            case "MATCH" -> {
                if (r.matchId() == null || !allowed(user, new Conv(null, "MATCH", null, null, r.matchId(), null))) {
                    throw notFound();
                }
                jdbc.queryForList("SELECT id FROM matches WHERE id = ? FOR UPDATE", UUID.class, r.matchId());
                id = existing("match_id = ?", r.matchId());
                if (id == null) {
                    id = create("MATCH", null, null, r.matchId(), null);
                }
            }
            case "TEAM" -> {
                if (r.teamId() == null || !allowed(user, new Conv(null, "TEAM", null, null, null, r.teamId()))) {
                    throw notFound();
                }
                jdbc.queryForList("SELECT id FROM official_teams WHERE id = ? FOR UPDATE", UUID.class, r.teamId());
                id = existing("team_id = ?", r.teamId());
                if (id == null) {
                    id = create("TEAM", null, null, null, r.teamId());
                }
            }
            default -> throw ApiException.invalidField("kind", FieldErrorCode.INVALID);
        }
        return summary(user, id);
    }

    private UUID existing(String where, Object... args) {
        return jdbc.query("SELECT id FROM conversations WHERE " + where, (rs, i) -> rs.getObject("id", UUID.class), args)
                .stream().findFirst().orElse(null);
    }

    private UUID create(String kind, UUID low, UUID high, UUID match, UUID team) {
        UUID id = UUID.randomUUID();
        // The caller holds a row lock that serialises creators, so the unique constraints are a backstop only.
        jdbc.update("INSERT INTO conversations (id, kind, direct_low, direct_high, match_id, team_id, created_at) VALUES (?,?,?,?,?,?,?)",
                id, kind, low, high, match, team, Timestamp.from(clock.instant()));
        return id;
    }

    @Transactional(readOnly = true)
    public List<ConversationResponse> list(UUID user, String kind) {
        List<UUID> candidates = jdbc.queryForList("""
                SELECT c.id FROM conversations c
                WHERE (c.kind = 'DIRECT' AND (c.direct_low = ? OR c.direct_high = ?))
                   OR (c.kind = 'MATCH' AND EXISTS (SELECT 1 FROM match_participants mp WHERE mp.match_id = c.match_id AND mp.user_id = ?))
                   OR (c.kind = 'TEAM' AND EXISTS (SELECT 1 FROM official_team_memberships t WHERE t.team_id = c.team_id AND t.user_id = ?))
                """, UUID.class, user, user, user, user);
        List<ConversationResponse> out = new ArrayList<>();
        for (UUID id : candidates) {
            Conv c = find(id).orElse(null);
            if (c != null && allowed(user, c) && (kind == null || kind.isBlank() || kind.equalsIgnoreCase(c.kind()))) {
                out.add(summary(user, id));
            }
        }
        out.sort((a, b) -> {
            Instant x = a.last() == null ? Instant.EPOCH : a.last().createdAt();
            Instant y = b.last() == null ? Instant.EPOCH : b.last().createdAt();
            return y.compareTo(x);
        });
        return out;
    }

    private ConversationResponse summary(UUID user, UUID id) {
        Conv c = find(id).orElseThrow(MessagingService::notFound);
        String title;
        UUID other = null;
        switch (c.kind()) {
            case "DIRECT" -> {
                other = user.equals(c.low()) ? c.high() : c.low();
                title = jdbc.queryForObject("SELECT display_name FROM player_profiles WHERE user_id = ?", String.class, other);
            }
            case "MATCH" -> title = jdbc.queryForObject("SELECT title FROM matches WHERE id = ?", String.class, c.matchId());
            default -> title = jdbc.queryForObject("SELECT name FROM official_teams WHERE id = ?", String.class, c.teamId());
        }
        List<Boolean> muted = jdbc.query("SELECT muted FROM conversation_state WHERE conversation_id = ? AND user_id = ?",
                (rs, i) -> rs.getBoolean(1), id, user);
        List<MessageResponse> last = visibleMessages(user, id, null, 1);
        return new ConversationResponse(id, c.kind(), title, c.matchId(), c.teamId(), other,
                !muted.isEmpty() && muted.get(0), unread(user, id), last.isEmpty() ? null : last.get(0));
    }

    private int unread(UUID user, UUID id) {
        Integer n = jdbc.queryForObject(BlockService.sql("""
                SELECT COUNT(*) FROM messages m
                WHERE m.conversation_id = ? AND m.sender_id <> ? AND NOT_BLOCKED(?, m.sender_id)
                  AND m.created_at > COALESCE((SELECT last_read_at FROM conversation_state WHERE conversation_id = ? AND user_id = ?),
                                              TIMESTAMP WITH TIME ZONE '1970-01-01 00:00:00+00')
                """), Integer.class, id, user, user, user, id, user);
        return n == null ? 0 : n;
    }

    @Transactional(readOnly = true)
    public List<MessageResponse> messages(UUID user, UUID conversationId, Instant before, int limit) {
        require(user, conversationId);
        return visibleMessages(user, conversationId, before, Math.max(1, Math.min(limit, PAGE)));
    }

    private List<MessageResponse> visibleMessages(UUID user, UUID id, Instant before, int limit) {
        return jdbc.query(BlockService.sql("""
                SELECT m.id, m.conversation_id, m.sender_id, p.display_name, m.body, m.client_id, m.created_at
                FROM messages m JOIN player_profiles p ON p.user_id = m.sender_id
                WHERE m.conversation_id = ? AND (m.sender_id = ? OR NOT_BLOCKED(?, m.sender_id)) AND m.created_at < ?
                ORDER BY m.created_at DESC, m.id LIMIT ?
                """), (rs, i) -> new MessageResponse(rs.getObject("id", UUID.class), rs.getObject("conversation_id", UUID.class),
                rs.getObject("sender_id", UUID.class), rs.getString("display_name"), rs.getString("body"), rs.getString("client_id"),
                rs.getTimestamp("created_at").toInstant()),
                id, user, user, user, Timestamp.from(before == null ? clock.instant().plusSeconds(60) : before), limit);
    }

    /** Idempotent on (conversation, sender, clientId): a retry returns the stored message and sends nothing twice. */
    @Transactional
    public MessageResponse send(UUID user, UUID conversationId, MessagingModels.SendRequest r) {
        require(user, conversationId);
        // One send at a time per conversation: makes the client-id idempotency check race-free on any database.
        jdbc.queryForList("SELECT id FROM conversations WHERE id = ? FOR UPDATE", UUID.class, conversationId);
        String body = r.body().trim();
        if (body.isEmpty()) {
            throw ApiException.invalidField("body", FieldErrorCode.REQUIRED);
        }
        List<MessageResponse> prior = jdbc.query("""
                SELECT m.id, m.conversation_id, m.sender_id, p.display_name, m.body, m.client_id, m.created_at
                FROM messages m JOIN player_profiles p ON p.user_id = m.sender_id
                WHERE m.conversation_id = ? AND m.sender_id = ? AND m.client_id = ?
                """, (rs, i) -> new MessageResponse(rs.getObject("id", UUID.class), rs.getObject("conversation_id", UUID.class),
                rs.getObject("sender_id", UUID.class), rs.getString("display_name"), rs.getString("body"), rs.getString("client_id"),
                rs.getTimestamp("created_at").toInstant()), conversationId, user, r.clientId());
        if (!prior.isEmpty()) {
            return prior.get(0);
        }
        UUID id = UUID.randomUUID();
        Instant now = clock.instant();
        jdbc.update("INSERT INTO messages (id, conversation_id, sender_id, body, client_id, created_at) VALUES (?,?,?,?,?,?)",
                id, conversationId, user, body, r.clientId(), Timestamp.from(now));
        markRead(user, conversationId, now);
        String name = jdbc.queryForObject("SELECT display_name FROM player_profiles WHERE user_id = ?", String.class, user);
        MessageResponse message = new MessageResponse(id, conversationId, user, name, body, r.clientId(), now);
        events.publish(message);
        return message;
    }

    @Transactional
    public void read(UUID user, UUID conversationId) {
        require(user, conversationId);
        markRead(user, conversationId, clock.instant());
    }

    private void markRead(UUID user, UUID conversationId, Instant at) {
        int updated = jdbc.update("UPDATE conversation_state SET last_read_at = ? WHERE conversation_id = ? AND user_id = ?",
                Timestamp.from(at), conversationId, user);
        if (updated == 0) {
            jdbc.update("INSERT INTO conversation_state (conversation_id, user_id, last_read_at) VALUES (?,?,?)",
                    conversationId, user, Timestamp.from(at));
        }
    }

    @Transactional
    public void mute(UUID user, UUID conversationId, boolean muted) {
        require(user, conversationId);
        int updated = jdbc.update("UPDATE conversation_state SET muted = ? WHERE conversation_id = ? AND user_id = ?", muted, conversationId, user);
        if (updated == 0) {
            jdbc.update("INSERT INTO conversation_state (conversation_id, user_id, muted) VALUES (?,?,?)", conversationId, user, muted);
        }
    }

    /** Users who may currently receive a message of this conversation (used to fan out live events). */
    @Transactional(readOnly = true)
    public List<UUID> recipients(UUID conversationId) {
        Conv c = find(conversationId).orElse(null);
        if (c == null) {
            return List.of();
        }
        List<UUID> candidates = switch (c.kind()) {
            case "DIRECT" -> List.of(c.low(), c.high());
            case "MATCH" -> jdbc.queryForList("SELECT user_id FROM match_participants WHERE match_id = ?", UUID.class, c.matchId());
            default -> jdbc.queryForList("SELECT user_id FROM official_team_memberships WHERE team_id = ?", UUID.class, c.teamId());
        };
        return candidates.stream().filter(u -> allowed(u, c)).toList();
    }

    private static ApiException notFound() {
        return new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, "Conversation not found");
    }
}
