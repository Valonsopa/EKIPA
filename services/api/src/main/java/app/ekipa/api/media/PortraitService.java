package app.ekipa.api.media;

import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import app.ekipa.api.error.FieldErrorCode;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import javax.imageio.ImageIO;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Portrait upload (T13). The file is decoded and written again as PNG, which drops EXIF (location, camera) and any
 * trailing data; type, size and dimensions are checked first. It is stored at most 512 px on its longer side
 * (avatars are small, and this keeps every download small). Others read it through the public profile rules.
 */
@Service
public class PortraitService {
    public static final int MAX_BYTES = 5 * 1024 * 1024;
    public static final int MIN_SIDE = 128;
    public static final int MAX_SIDE = 4096;
    /** Longest side of the stored picture. */
    public static final int STORED_SIDE = 512;

    public record Portrait(UUID assetId, int width, int height, boolean backgroundRemoved) {
    }

    private final JdbcTemplate jdbc;
    private final MediaStorage storage;
    private final BackgroundRemover remover;
    private final Clock clock;

    public PortraitService(JdbcTemplate jdbc, MediaStorage storage, BackgroundRemover remover, Clock clock) {
        this.jdbc = jdbc;
        this.storage = storage;
        this.remover = remover;
        this.clock = clock;
    }

    @Transactional
    public Portrait upload(UUID userId, byte[] data, boolean removeBackground) {
        if (!storage.isAvailable()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, ErrorCode.SERVICE_UNAVAILABLE);
        }
        if (data == null || data.length == 0) {
            throw ApiException.invalidField("image", FieldErrorCode.REQUIRED);
        }
        if (data.length > MAX_BYTES) {
            throw ApiException.invalidField("image", FieldErrorCode.TOO_LONG);
        }
        BufferedImage image = decode(data);
        if (image.getWidth() < MIN_SIDE || image.getHeight() < MIN_SIDE) {
            throw ApiException.invalidField("image", FieldErrorCode.TOO_SHORT);
        }
        if (image.getWidth() > MAX_SIDE || image.getHeight() > MAX_SIDE) {
            throw ApiException.invalidField("image", FieldErrorCode.TOO_LONG);
        }
        image = fit(image, STORED_SIDE);
        byte[] png = encode(image);
        boolean removed = false;
        if (removeBackground && remover.isAvailable()) {
            Optional<byte[]> cut = remover.remove(png);
            if (cut.isPresent()) {
                png = cut.get();
                removed = true;
            }
        }
        deleteFor(userId);
        UUID id = UUID.randomUUID();
        String key = "portraits/" + userId + "/" + id + ".png";
        storage.put(key, png, "image/png");
        jdbc.update("""
                INSERT INTO media_assets (id, owner_user_id, kind, content_type, byte_size, width, height,
                                          background_removed, storage_key, created_at)
                VALUES (?, ?, 'PORTRAIT', 'image/png', ?, ?, ?, ?, ?, ?)
                """, id, userId, png.length, image.getWidth(), image.getHeight(), removed, key,
                Timestamp.from(clock.instant()));
        return new Portrait(id, image.getWidth(), image.getHeight(), removed);
    }

    @Transactional(readOnly = true)
    public Optional<byte[]> read(UUID userId) {
        List<String> keys = jdbc.queryForList(
                "SELECT storage_key FROM media_assets WHERE owner_user_id = ? AND kind = 'PORTRAIT'", String.class, userId);
        return keys.isEmpty() ? Optional.empty() : storage.get(keys.get(0));
    }

    /** Removes the person's portrait from storage and the table; used by "remove photo" and account deletion. */
    @Transactional
    public void deleteFor(UUID userId) {
        for (String key : jdbc.queryForList("SELECT storage_key FROM media_assets WHERE owner_user_id = ?", String.class, userId)) {
            storage.delete(key);
        }
        jdbc.update("DELETE FROM media_assets WHERE owner_user_id = ?", userId);
    }

    /** Reads a PNG or JPEG (checked by its first bytes); anything else is an invalid "image" field. */
    public static BufferedImage decode(byte[] data) {
        boolean png = data.length > 8 && (data[0] & 0xFF) == 0x89 && data[1] == 'P' && data[2] == 'N' && data[3] == 'G';
        boolean jpeg = data.length > 3 && (data[0] & 0xFF) == 0xFF && (data[1] & 0xFF) == 0xD8 && (data[2] & 0xFF) == 0xFF;
        if (!png && !jpeg) {
            throw ApiException.invalidField("image", FieldErrorCode.INVALID_FORMAT);
        }
        try {
            BufferedImage image = ImageIO.read(new ByteArrayInputStream(data));
            if (image == null) {
                throw ApiException.invalidField("image", FieldErrorCode.INVALID_FORMAT);
            }
            return image;
        } catch (IOException | RuntimeException exception) {
            if (exception instanceof ApiException api) {
                throw api;
            }
            throw ApiException.invalidField("image", FieldErrorCode.INVALID_FORMAT);
        }
    }

    /** Scales the picture down (never up) so its longer side is at most {@code side}, keeping the proportions. */
    public static BufferedImage fit(BufferedImage image, int side) {
        int longer = Math.max(image.getWidth(), image.getHeight());
        if (longer <= side) {
            return image;
        }
        double scale = (double) side / longer;
        int width = Math.max(1, (int) Math.round(image.getWidth() * scale));
        int height = Math.max(1, (int) Math.round(image.getHeight() * scale));
        BufferedImage out = new BufferedImage(width, height, BufferedImage.TYPE_INT_ARGB);
        java.awt.Graphics2D g = out.createGraphics();
        try {
            g.setRenderingHint(java.awt.RenderingHints.KEY_INTERPOLATION, java.awt.RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            g.setRenderingHint(java.awt.RenderingHints.KEY_RENDERING, java.awt.RenderingHints.VALUE_RENDER_QUALITY);
            g.drawImage(image, 0, 0, width, height, null);
        } finally {
            g.dispose();
        }
        return out;
    }

    private static byte[] encode(BufferedImage image) {
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            ImageIO.write(image, "png", out);
            return out.toByteArray();
        } catch (IOException exception) {
            throw new IllegalStateException(exception);
        }
    }
}
