package app.ekipa.api.teammatch;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.Optional;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Signs and verifies QR check-in tokens with HMAC-SHA256.
 *
 * <p>A token looks like {@code ekc1.<payload>.<signature>}. The payload (base64url) holds the team match id,
 * the player's user id, a random nonce and the expiry second. The signature covers {@code ekc1.<payload>},
 * so a token cannot be changed or moved to another match or player without the secret.
 *
 * <p>The secret comes from {@code APP_CHECKIN_TOKEN_SECRET} (at least 32 characters). When it is missing,
 * QR check-in is unavailable, unless {@code app.check-in.allow-ephemeral-secret} is true (dev and test
 * profiles only): then a random secret is made at start-up, so tokens stop working after a restart.
 */
@Component
public class CheckInTokenSigner {
    static final String PREFIX = "ekc1.";
    private static final int MIN_SECRET_LENGTH = 32;
    private static final int PAYLOAD_BYTES = 16 + 16 + 16 + 8;
    private static final Logger log = LoggerFactory.getLogger(CheckInTokenSigner.class);
    private static final Base64.Encoder ENCODER = Base64.getUrlEncoder().withoutPadding();
    private static final Base64.Decoder DECODER = Base64.getUrlDecoder();

    private final byte[] key;

    public CheckInTokenSigner(
            @Value("${app.check-in.token-secret:}") String secret,
            @Value("${app.check-in.allow-ephemeral-secret:false}") boolean allowEphemeralSecret) {
        if (secret != null && !secret.isBlank()) {
            if (secret.length() < MIN_SECRET_LENGTH) {
                throw new IllegalStateException(
                        "APP_CHECKIN_TOKEN_SECRET must be at least " + MIN_SECRET_LENGTH + " characters");
            }
            this.key = secret.getBytes(StandardCharsets.UTF_8);
        } else if (allowEphemeralSecret) {
            this.key = new byte[32];
            new SecureRandom().nextBytes(this.key);
            log.warn("APP_CHECKIN_TOKEN_SECRET is not set; using a random check-in secret for this process only");
        } else {
            this.key = null;
            log.info("APP_CHECKIN_TOKEN_SECRET is not set; QR check-in is unavailable");
        }
    }

    public boolean isAvailable() {
        return key != null;
    }

    /** The claims a valid token carries. */
    public record Claims(UUID matchId, UUID userId, UUID nonce, Instant expiresAt) {}

    public String sign(Claims claims) {
        requireKey();
        ByteBuffer payload = ByteBuffer.allocate(PAYLOAD_BYTES);
        putUuid(payload, claims.matchId());
        putUuid(payload, claims.userId());
        putUuid(payload, claims.nonce());
        payload.putLong(claims.expiresAt().getEpochSecond());
        String body = PREFIX + ENCODER.encodeToString(payload.array());
        return body + "." + ENCODER.encodeToString(mac(body));
    }

    /**
     * Returns the claims when the token is well formed and its signature is valid. Expiry is not checked
     * here; the caller compares {@link Claims#expiresAt()} with its clock.
     */
    public Optional<Claims> verify(String token) {
        requireKey();
        if (token == null || !token.startsWith(PREFIX) || token.length() > 200) {
            return Optional.empty();
        }
        int dot = token.lastIndexOf('.');
        if (dot <= PREFIX.length()) {
            return Optional.empty();
        }
        String body = token.substring(0, dot);
        byte[] signature;
        byte[] payload;
        try {
            signature = DECODER.decode(token.substring(dot + 1));
            payload = DECODER.decode(body.substring(PREFIX.length()));
        } catch (IllegalArgumentException malformed) {
            return Optional.empty();
        }
        if (!MessageDigest.isEqual(mac(body), signature) || payload.length != PAYLOAD_BYTES) {
            return Optional.empty();
        }
        ByteBuffer buffer = ByteBuffer.wrap(payload);
        return Optional.of(new Claims(
                getUuid(buffer), getUuid(buffer), getUuid(buffer), Instant.ofEpochSecond(buffer.getLong())));
    }

    private byte[] mac(String body) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key, "HmacSHA256"));
            return mac.doFinal(body.getBytes(StandardCharsets.US_ASCII));
        } catch (GeneralSecurityException exception) {
            throw new IllegalStateException("HmacSHA256 is not available", exception);
        }
    }

    private void requireKey() {
        if (key == null) {
            throw new IllegalStateException("QR check-in is unavailable");
        }
    }

    private static void putUuid(ByteBuffer buffer, UUID value) {
        buffer.putLong(value.getMostSignificantBits());
        buffer.putLong(value.getLeastSignificantBits());
    }

    private static UUID getUuid(ByteBuffer buffer) {
        return new UUID(buffer.getLong(), buffer.getLong());
    }
}
