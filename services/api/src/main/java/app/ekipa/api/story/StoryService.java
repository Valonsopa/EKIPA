package app.ekipa.api.story;

import app.ekipa.api.block.BlockService;
import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import app.ekipa.api.error.FieldErrorCode;
import app.ekipa.api.media.MediaStorage;
import app.ekipa.api.media.PortraitService;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.MemoryCacheImageOutputStream;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Photo posts after a match ("stories"). A post is one picture with an optional caption and an optional match the
 * poster played in. Friends (not blocked either way) see it for 24 hours; then it and its file are removed. The
 * picture is decoded and written again as JPEG (at most 1080 px on its longer side), which drops EXIF such as the
 * location where it was taken.
 */
@Service
public class StoryService {
    public static final int MAX_BYTES = 10 * 1024 * 1024;
    public static final int MIN_SIDE = 128;
    public static final int MAX_SIDE = 8192;
    public static final int STORED_SIDE = 1080;
    public static final int CAPTION_MAX = 200;
    public static final Duration LIFETIME = Duration.ofHours(24);

    public record StoryItem(UUID id, String caption, UUID matchId, String matchTitle, int width, int height,
                            Instant createdAt, Instant expiresAt, boolean seen) {
    }

    /** One person's live posts, oldest first, as the story row shows them. */
    public record StoryGroup(UUID userId, String username, String displayName, boolean you, boolean allSeen,
                             List<StoryItem> stories) {
    }

    private final JdbcTemplate jdbc;
    private final MediaStorage storage;
    private final Clock clock;

    public StoryService(JdbcTemplate jdbc, MediaStorage storage, Clock clock) {
        this.jdbc = jdbc;
        this.storage = storage;
        this.clock = clock;
    }

    @Transactional
    public StoryItem create(UUID userId, byte[] data, String caption, UUID matchId) {
        if (!storage.isAvailable()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, ErrorCode.SERVICE_UNAVAILABLE);
        }
        if (data == null || data.length == 0) {
            throw ApiException.invalidField("image", FieldErrorCode.REQUIRED);
        }
        if (data.length > MAX_BYTES) {
            throw ApiException.invalidField("image", FieldErrorCode.TOO_LONG);
        }
        String text = caption == null ? null : caption.strip();
        if (text != null && text.isEmpty()) {
            text = null;
        }
        if (text != null && text.codePointCount(0, text.length()) > CAPTION_MAX) {
            throw ApiException.invalidField("caption", FieldErrorCode.TOO_LONG);
        }
        String matchTitle = null;
        if (matchId != null) {
            List<String> titles = jdbc.queryForList("""
                    SELECT m.title FROM matches m
                    WHERE m.id = ? AND (m.owner_id = ?
                       OR EXISTS (SELECT 1 FROM match_participants mp WHERE mp.match_id = m.id AND mp.user_id = ?))
                    """, String.class, matchId, userId, userId);
            if (titles.isEmpty()) {
                throw ApiException.invalidField("matchId", FieldErrorCode.INVALID_FORMAT);
            }
            matchTitle = titles.get(0);
        }
        BufferedImage image = PortraitService.decode(data);
        if (image.getWidth() < MIN_SIDE || image.getHeight() < MIN_SIDE) {
            throw ApiException.invalidField("image", FieldErrorCode.TOO_SHORT);
        }
        if (image.getWidth() > MAX_SIDE || image.getHeight() > MAX_SIDE) {
            throw ApiException.invalidField("image", FieldErrorCode.TOO_LONG);
        }
        BufferedImage fitted = PortraitService.fit(image, STORED_SIDE);
        byte[] jpeg = jpeg(fitted);
        UUID id = UUID.randomUUID();
        String key = "stories/" + userId + "/" + id + ".jpg";
        Instant now = clock.instant();
        Instant expires = now.plus(LIFETIME);
        storage.put(key, jpeg, "image/jpeg");
        jdbc.update("""
                INSERT INTO stories (id, user_id, match_id, caption, storage_key, width, height, created_at, expires_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, id, userId, matchId, text, key, fitted.getWidth(), fitted.getHeight(),
                Timestamp.from(now), Timestamp.from(expires));
        return new StoryItem(id, text, matchId, matchTitle, fitted.getWidth(), fitted.getHeight(), now, expires, true);
    }

    /** The viewer's own posts first, then friends with something unseen, then the rest; newest post first within each. */
    @Transactional
    public List<StoryGroup> feed(UUID viewer) {
        purgeExpired();
        Instant now = clock.instant();
        record Row(UUID userId, String username, String displayName, StoryItem item) {
        }
        List<Row> rows = jdbc.query(BlockService.sql("""
                SELECT s.id, s.user_id, s.caption, s.match_id, m.title, s.width, s.height, s.created_at, s.expires_at,
                       p.username, p.display_name,
                       EXISTS (SELECT 1 FROM story_views v WHERE v.story_id = s.id AND v.viewer_user_id = ?) AS seen
                FROM stories s
                JOIN player_profiles p ON p.user_id = s.user_id
                JOIN users u ON u.id = s.user_id AND u.deleted_at IS NULL
                LEFT JOIN matches m ON m.id = s.match_id
                WHERE s.expires_at > ?
                  AND (s.user_id = ?
                       OR (EXISTS (SELECT 1 FROM friendships f
                                   WHERE (f.low_user_id = s.user_id AND f.high_user_id = ?)
                                      OR (f.low_user_id = ? AND f.high_user_id = s.user_id))
                           AND NOT_BLOCKED(s.user_id, ?)))
                ORDER BY s.created_at, s.id
                """), (rs, i) -> {
                    UUID owner = rs.getObject("user_id", UUID.class);
                    return new Row(owner, rs.getString("username"), rs.getString("display_name"), new StoryItem(
                            rs.getObject("id", UUID.class), rs.getString("caption"), rs.getObject("match_id", UUID.class),
                            rs.getString("title"), rs.getInt("width"), rs.getInt("height"),
                            rs.getTimestamp("created_at").toInstant(), rs.getTimestamp("expires_at").toInstant(),
                            owner.equals(viewer) || rs.getBoolean("seen")));
                }, viewer, Timestamp.from(now), viewer, viewer, viewer, viewer, viewer);
        Map<UUID, List<Row>> byUser = new LinkedHashMap<>();
        for (Row row : rows) {
            byUser.computeIfAbsent(row.userId(), k -> new ArrayList<>()).add(row);
        }
        List<StoryGroup> groups = new ArrayList<>();
        for (List<Row> list : byUser.values()) {
            Row first = list.get(0);
            List<StoryItem> items = list.stream().map(Row::item).toList();
            boolean allSeen = items.stream().allMatch(StoryItem::seen);
            groups.add(new StoryGroup(first.userId(), first.username(), first.displayName(), first.userId().equals(viewer),
                    allSeen, items));
        }
        groups.sort((a, b) -> {
            if (a.you() != b.you()) {
                return a.you() ? -1 : 1;
            }
            if (a.allSeen() != b.allSeen()) {
                return a.allSeen() ? 1 : -1;
            }
            Instant x = a.stories().get(a.stories().size() - 1).createdAt();
            Instant y = b.stories().get(b.stories().size() - 1).createdAt();
            return y.compareTo(x);
        });
        return groups;
    }

    /** The picture, for the poster and their friends while it is live; anyone else gets 404 as if it did not exist. */
    @Transactional(readOnly = true)
    public byte[] image(UUID viewer, UUID storyId) {
        String key = visibleKey(viewer, storyId);
        return storage.get(key).orElseThrow(StoryService::notFound);
    }

    @Transactional
    public void markSeen(UUID viewer, UUID storyId) {
        visibleKey(viewer, storyId);
        Integer seen = jdbc.queryForObject("SELECT COUNT(*) FROM story_views WHERE story_id = ? AND viewer_user_id = ?",
                Integer.class, storyId, viewer);
        if (seen == null || seen == 0) {
            jdbc.update("INSERT INTO story_views (story_id, viewer_user_id, seen_at) VALUES (?, ?, ?)",
                    storyId, viewer, Timestamp.from(clock.instant()));
        }
    }

    @Transactional
    public void delete(UUID userId, UUID storyId) {
        List<String> keys = jdbc.queryForList("SELECT storage_key FROM stories WHERE id = ? AND user_id = ?",
                String.class, storyId, userId);
        if (keys.isEmpty()) {
            throw notFound();
        }
        storage.delete(keys.get(0));
        jdbc.update("DELETE FROM story_views WHERE story_id = ?", storyId);
        jdbc.update("DELETE FROM stories WHERE id = ?", storyId);
    }

    /** Account deletion: the person's posts with their files, and the record of what they saw. */
    @Transactional
    public void deleteAllFor(UUID userId) {
        for (String key : jdbc.queryForList("SELECT storage_key FROM stories WHERE user_id = ?", String.class, userId)) {
            storage.delete(key);
        }
        jdbc.update("DELETE FROM story_views WHERE story_id IN (SELECT id FROM stories WHERE user_id = ?)", userId);
        jdbc.update("DELETE FROM stories WHERE user_id = ?", userId);
        jdbc.update("DELETE FROM story_views WHERE viewer_user_id = ?", userId);
    }

    /** Removes posts older than 24 hours, file first. Runs whenever the story row loads, so nothing outlives a day by much. */
    @Transactional
    public int purgeExpired() {
        Timestamp now = Timestamp.from(clock.instant());
        List<Map<String, Object>> expired = jdbc.queryForList(
                "SELECT id, storage_key FROM stories WHERE expires_at <= ? ORDER BY expires_at LIMIT 200", now);
        for (Map<String, Object> row : expired) {
            Object id = row.get("id");
            UUID storyId = id instanceof UUID uuid ? uuid : UUID.fromString(String.valueOf(id));
            storage.delete(String.valueOf(row.get("storage_key")));
            jdbc.update("DELETE FROM story_views WHERE story_id = ?", storyId);
            jdbc.update("DELETE FROM stories WHERE id = ?", storyId);
        }
        return expired.size();
    }

    private String visibleKey(UUID viewer, UUID storyId) {
        List<String> keys = jdbc.queryForList(BlockService.sql("""
                SELECT s.storage_key FROM stories s
                JOIN users u ON u.id = s.user_id AND u.deleted_at IS NULL
                WHERE s.id = ? AND s.expires_at > ?
                  AND (s.user_id = ?
                       OR (EXISTS (SELECT 1 FROM friendships f
                                   WHERE (f.low_user_id = s.user_id AND f.high_user_id = ?)
                                      OR (f.low_user_id = ? AND f.high_user_id = s.user_id))
                           AND NOT_BLOCKED(s.user_id, ?)))
                """), String.class, storyId, Timestamp.from(clock.instant()), viewer, viewer, viewer, viewer, viewer);
        return keys.stream().findFirst().orElseThrow(StoryService::notFound);
    }

    private static ApiException notFound() {
        return new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND);
    }

    private static byte[] jpeg(BufferedImage source) {
        BufferedImage rgb = new BufferedImage(source.getWidth(), source.getHeight(), BufferedImage.TYPE_INT_RGB);
        Graphics2D g = rgb.createGraphics();
        try {
            g.setColor(Color.BLACK);
            g.fillRect(0, 0, rgb.getWidth(), rgb.getHeight());
            g.drawImage(source, 0, 0, null);
        } finally {
            g.dispose();
        }
        ImageWriter writer = ImageIO.getImageWritersByFormatName("jpeg").next();
        try (ByteArrayOutputStream out = new ByteArrayOutputStream();
             MemoryCacheImageOutputStream stream = new MemoryCacheImageOutputStream(out)) {
            ImageWriteParam param = writer.getDefaultWriteParam();
            param.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
            param.setCompressionQuality(0.85f);
            writer.setOutput(stream);
            writer.write(null, new IIOImage(rgb, null, null), param);
            stream.flush();
            return out.toByteArray();
        } catch (IOException exception) {
            throw new IllegalStateException(exception);
        } finally {
            writer.dispose();
        }
    }
}
