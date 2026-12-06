package app.ekipa.api.notification;

import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.FieldErrorCode;
import app.ekipa.api.messaging.MessageEvents;
import app.ekipa.api.messaging.MessagingModels;
import app.ekipa.api.messaging.MessagingService;
import jakarta.annotation.PostConstruct;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Notification centre and push (T20). Every notification is stored first, so it shows in the app whatever push does.
 * Push respects category preferences and quiet hours (the player's own zone, from their country), is de-duplicated per
 * conversation, and is never used for presence ("Ready to Play") or animations. Deep links are typed
 * ({@code conversation:<id>}, {@code player:<id>}) and the phone validates them before navigating.
 */
@Service
public class NotificationService {
    public record Item(UUID id, String kind, String category, String actorName, String deepLink, Instant createdAt, boolean read) {
    }

    public record Preferences(boolean messages, boolean social, boolean matches, Integer quietStartHour, Integer quietEndHour) {
    }

    private final JdbcTemplate jdbc;
    private final Clock clock;
    private final PushSender push;
    private final MessageEvents events;
    private final MessagingService messaging;

    public NotificationService(JdbcTemplate jdbc, Clock clock, PushSender push, MessageEvents events, MessagingService messaging) {
        this.jdbc = jdbc;
        this.clock = clock;
        this.push = push;
        this.events = events;
        this.messaging = messaging;
    }

    @PostConstruct
    void listen() {
        events.subscribe(this::onMessage);
    }

    private void onMessage(MessagingModels.MessageResponse m) {
        for (UUID user : messaging.recipients(m.conversationId())) {
            if (user.equals(m.senderId()) || muted(user, m.conversationId())) {
                continue;
            }
            notify(user, "MESSAGE", "MESSAGES", m.senderName(), "conversation:" + m.conversationId(), "MSG:" + m.conversationId());
        }
    }

    private boolean muted(UUID user, UUID conversation) {
        List<Boolean> rows = jdbc.query("SELECT muted FROM conversation_state WHERE conversation_id = ? AND user_id = ?",
                (rs, i) -> rs.getBoolean(1), conversation, user);
        return !rows.isEmpty() && rows.get(0);
    }

    /** Stores (or refreshes, for the same unread dedupe key) a notification and pushes it when allowed. */
    @Transactional
    public void notify(UUID userId, String kind, String category, String actorName, String deepLink, String dedupeKey) {
        Timestamp now = Timestamp.from(clock.instant());
        int refreshed = dedupeKey == null ? 0 : jdbc.update(
                "UPDATE notifications SET created_at = ?, actor_name = ? WHERE user_id = ? AND dedupe_key = ? AND read_at IS NULL",
                now, actorName, userId, dedupeKey);
        if (refreshed > 0) {
            return; // the unread one is already there and already pushed once
        }
        jdbc.update("INSERT INTO notifications (id, user_id, kind, category, actor_name, deep_link, dedupe_key, created_at) VALUES (?,?,?,?,?,?,?,?)",
                UUID.randomUUID(), userId, kind, category, actorName, deepLink, dedupeKey, now);
        pushIfAllowed(userId, kind, category, actorName, deepLink);
    }

    private void pushIfAllowed(UUID userId, String kind, String category, String actor, String deepLink) {
        if (!push.isAvailable()) {
            return;
        }
        Preferences p = preferences(userId);
        boolean on = switch (category) {
            case "MESSAGES" -> p.messages();
            case "SOCIAL" -> p.social();
            default -> p.matches();
        };
        if (!on || inQuietHours(userId, p)) {
            return;
        }
        String locale = jdbc.query("SELECT locale FROM player_profiles WHERE user_id = ?", (rs, i) -> rs.getString(1), userId)
                .stream().findFirst().orElse("en");
        String[] text = text(locale, kind, actor == null ? "" : actor);
        for (String token : jdbc.queryForList("SELECT token FROM device_tokens WHERE user_id = ?", String.class, userId)) {
            // Retries and token clean-up: a rejected token is removed so it is not tried again.
            if (!push.send(token, text[0], text[1], Map.of("deepLink", deepLink))) {
                jdbc.update("DELETE FROM device_tokens WHERE token = ?", token);
            }
        }
    }

    boolean inQuietHours(UUID userId, Preferences p) {
        if (p.quietStartHour() == null || p.quietEndHour() == null) {
            return false;
        }
        List<String> country = jdbc.query("SELECT country_code FROM player_profiles WHERE user_id = ?", (rs, i) -> rs.getString(1), userId);
        String c = country.isEmpty() ? null : country.get(0);
        ZoneId zone = "AL".equals(c) ? ZoneId.of("Europe/Tirane") : "XK".equals(c) ? ZoneId.of("Europe/Belgrade") : ZoneId.of("Europe/Skopje");
        int hour = clock.instant().atZone(zone).getHour();
        int from = p.quietStartHour();
        int to = p.quietEndHour();
        return from <= to ? hour >= from && hour < to : hour >= from || hour < to;
    }

    private static String[] text(String locale, String kind, String actor) {
        return switch (locale) {
            case "sq" -> switch (kind) {
                case "MESSAGE" -> new String[] {actor, "Mesazh i ri"};
                case "FRIEND_REQUEST" -> new String[] {actor, "Të dërgoi një kërkesë miqësie"};
                default -> new String[] {actor, "Tani jeni miq"};
            };
            case "mk" -> switch (kind) {
                case "MESSAGE" -> new String[] {actor, "Нова порака"};
                case "FRIEND_REQUEST" -> new String[] {actor, "Ти испрати барање за пријателство"};
                default -> new String[] {actor, "Сега сте пријатели"};
            };
            default -> switch (kind) {
                case "MESSAGE" -> new String[] {actor, "New message"};
                case "FRIEND_REQUEST" -> new String[] {actor, "sent you a friend request"};
                default -> new String[] {actor, "is now your friend"};
            };
        };
    }

    @Transactional(readOnly = true)
    public List<Item> list(UUID userId) {
        return jdbc.query("""
                SELECT id, kind, category, actor_name, deep_link, created_at, read_at FROM notifications
                WHERE user_id = ? ORDER BY created_at DESC LIMIT 100
                """, (rs, i) -> new Item(rs.getObject("id", UUID.class), rs.getString("kind"), rs.getString("category"),
                rs.getString("actor_name"), rs.getString("deep_link"), rs.getTimestamp("created_at").toInstant(),
                rs.getTimestamp("read_at") != null), userId);
    }

    @Transactional
    public void markRead(UUID userId, UUID id) {
        jdbc.update("UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ? AND read_at IS NULL",
                Timestamp.from(clock.instant()), id, userId);
    }

    @Transactional
    public void markAllRead(UUID userId) {
        jdbc.update("UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL", Timestamp.from(clock.instant()), userId);
    }

    @Transactional(readOnly = true)
    public Preferences preferences(UUID userId) {
        List<Preferences> rows = jdbc.query("SELECT messages, social, matches, quiet_start_hour, quiet_end_hour FROM notification_preferences WHERE user_id = ?",
                (rs, i) -> new Preferences(rs.getBoolean(1), rs.getBoolean(2), rs.getBoolean(3),
                        (Integer) rs.getObject(4), (Integer) rs.getObject(5)), userId);
        return rows.isEmpty() ? new Preferences(true, true, true, null, null) : rows.get(0);
    }

    @Transactional
    public Preferences savePreferences(UUID userId, Preferences p) {
        boolean oneSided = (p.quietStartHour() == null) != (p.quietEndHour() == null);
        boolean range = (p.quietStartHour() != null && (p.quietStartHour() < 0 || p.quietStartHour() > 23))
                || (p.quietEndHour() != null && (p.quietEndHour() < 0 || p.quietEndHour() > 23));
        if (oneSided || range) {
            throw ApiException.invalidField("quietHours", FieldErrorCode.INVALID);
        }
        int updated = jdbc.update("UPDATE notification_preferences SET messages = ?, social = ?, matches = ?, quiet_start_hour = ?, quiet_end_hour = ? WHERE user_id = ?",
                p.messages(), p.social(), p.matches(), p.quietStartHour(), p.quietEndHour(), userId);
        if (updated == 0) {
            jdbc.update("INSERT INTO notification_preferences (user_id, messages, social, matches, quiet_start_hour, quiet_end_hour) VALUES (?,?,?,?,?,?)",
                    userId, p.messages(), p.social(), p.matches(), p.quietStartHour(), p.quietEndHour());
        }
        return p;
    }

    @Transactional
    public void registerDevice(UUID userId, String token, String platform) {
        if (!"ios".equals(platform) && !"android".equals(platform)) {
            throw ApiException.invalidField("platform", FieldErrorCode.INVALID);
        }
        // A token belongs to one person at a time (a shared phone after a sign-out and sign-in).
        jdbc.update("DELETE FROM device_tokens WHERE token = ?", token);
        jdbc.update("INSERT INTO device_tokens (token, user_id, platform, created_at) VALUES (?,?,?,?)",
                token, userId, platform, Timestamp.from(clock.instant()));
    }

    @Transactional
    public void unregisterDevice(UUID userId, String token) {
        jdbc.update("DELETE FROM device_tokens WHERE token = ? AND user_id = ?", token, userId);
    }
}
