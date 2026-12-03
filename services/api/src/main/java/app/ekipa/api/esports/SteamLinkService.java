package app.ekipa.api.esports;

import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.Arrays;
import java.util.Base64;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.util.MultiValueMap;

/**
 * Links a Steam account through Steam's official OpenID 2.0 sign-in (AC-21).
 *
 * <p>Flow: {@link #start} stores a single-use random state and returns Steam's sign-in URL whose
 * {@code openid.return_to} carries that state. Steam sends the browser back to {@link #complete}, which
 * <ol>
 *   <li>consumes the state once (a replayed response finds it used),</li>
 *   <li>checks the response locally: mode, namespace, the exact return URL, Steam's endpoint, the claimed ID
 *       format, that all security-relevant fields are signed, and the freshness and uniqueness of
 *       {@code openid.response_nonce},</li>
 *   <li>asks Steam to confirm the signature ({@code check_authentication}), and only then</li>
 *   <li>stores the SteamID64: one Steam account per user, and one user per Steam account.</li>
 * </ol>
 */
@Service
public class SteamLinkService {
    private static final Logger log = LoggerFactory.getLogger(SteamLinkService.class);
    private static final Pattern NONCE = Pattern.compile("^(\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z)\\S*$");
    private static final Pattern APP_REDIRECT = Pattern.compile("^[a-z][a-z0-9+.-]*://[^\\s#?]*$");
    private static final Duration NONCE_FUTURE_SKEW = Duration.ofMinutes(1);
    private static final SecureRandom RANDOM = new SecureRandom();

    private final JdbcTemplate jdbcTemplate;
    private final TransactionTemplate transactions;
    private final Clock clock;
    private final SteamOpenIdVerifier verifier;
    private final String publicBaseUrl;
    private final String defaultAppRedirect;
    private final List<String> allowedAppRedirectPrefixes;
    private final Duration attemptTtl;
    private final Duration nonceMaxAge;

    public SteamLinkService(
            JdbcTemplate jdbcTemplate,
            PlatformTransactionManager transactionManager,
            Clock clock,
            SteamOpenIdVerifier verifier,
            @Value("${app.public-base-url:}") String publicBaseUrl,
            @Value("${app.steam.app-redirect-uri:ekipa://steam-link}") String defaultAppRedirect,
            @Value("${app.steam.allowed-app-redirect-prefixes:ekipa://}") List<String> allowedAppRedirectPrefixes,
            @Value("${app.steam.link-attempt-ttl:PT10M}") Duration attemptTtl,
            @Value("${app.steam.nonce-max-age:PT5M}") Duration nonceMaxAge) {
        this.jdbcTemplate = jdbcTemplate;
        this.transactions = new TransactionTemplate(transactionManager);
        this.clock = clock;
        this.verifier = verifier;
        this.publicBaseUrl = normalizeBaseUrl(publicBaseUrl);
        this.defaultAppRedirect = defaultAppRedirect;
        this.allowedAppRedirectPrefixes = allowedAppRedirectPrefixes.stream()
                .map(String::strip).filter(prefix -> !prefix.isEmpty()).toList();
        this.attemptTtl = attemptTtl;
        this.nonceMaxAge = nonceMaxAge;
        if (this.publicBaseUrl == null) {
            log.info("APP_PUBLIC_BASE_URL is not set; Steam linking is unavailable");
        }
    }

    public boolean isAvailable() {
        return publicBaseUrl != null;
    }

    public SteamLinkStatusResponse status(UUID userId) {
        return jdbcTemplate.query("SELECT steam_id, linked_at FROM steam_accounts WHERE user_id = ?",
                        (rs, row) -> new SteamLinkStatusResponse(isAvailable(), true, rs.getString("steam_id"),
                                profileUrl(rs.getString("steam_id")),
                                rs.getTimestamp("linked_at").toInstant()),
                        userId)
                .stream().findFirst()
                .orElseGet(() -> new SteamLinkStatusResponse(isAvailable(), false, null, null, null));
    }

    public Optional<String> linkedSteamId(UUID userId) {
        return jdbcTemplate.queryForList("SELECT steam_id FROM steam_accounts WHERE user_id = ?", String.class, userId)
                .stream().findFirst();
    }

    public SteamLinkStartResponse start(UUID userId, String requestedAppRedirect) {
        if (!isAvailable()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, ErrorCode.STEAM_UNAVAILABLE);
        }
        String appRedirect = allowedAppRedirect(requestedAppRedirect);
        if (linkedSteamId(userId).isPresent()) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.STEAM_ALREADY_LINKED);
        }
        byte[] stateBytes = new byte[32];
        RANDOM.nextBytes(stateBytes);
        String state = Base64.getUrlEncoder().withoutPadding().encodeToString(stateBytes);
        Instant now = clock.instant();
        Instant expiresAt = now.plus(attemptTtl);
        jdbcTemplate.update("""
                INSERT INTO steam_link_attempts (id, user_id, state_hash, app_redirect_uri, created_at, expires_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """, UUID.randomUUID(), userId, sha256(state), appRedirect,
                Timestamp.from(now), Timestamp.from(expiresAt));

        Map<String, String> query = new LinkedHashMap<>();
        query.put("openid.ns", SteamOpenId.NS);
        query.put("openid.mode", "checkid_setup");
        query.put("openid.return_to", returnTo(state));
        query.put("openid.realm", publicBaseUrl + "/");
        query.put("openid.identity", SteamOpenId.IDENTIFIER_SELECT);
        query.put("openid.claimed_id", SteamOpenId.IDENTIFIER_SELECT);
        String authUrl = verifier.endpoint() + "?" + query.entrySet().stream()
                .map(entry -> encode(entry.getKey()) + "=" + encode(entry.getValue()))
                .collect(Collectors.joining("&"));
        return new SteamLinkStartResponse(authUrl, expiresAt);
    }

    public void unlink(UUID userId) {
        jdbcTemplate.update("DELETE FROM steam_accounts WHERE user_id = ?", userId);
    }

    /**
     * Handles Steam's redirect back to {@code return_to} and answers where the browser goes next: the app
     * address of the attempt with {@code status=linked}, {@code status=cancelled} or
     * {@code status=error&code=...}. Never throws for bad input.
     */
    public URI complete(MultiValueMap<String, String> query) {
        String state = single(query, "state");
        if (state == null || state.length() > 100) {
            return redirect(defaultAppRedirect, ErrorCode.STEAM_LINK_INVALID);
        }
        Attempt attempt = jdbcTemplate.query("""
                        SELECT id, user_id, app_redirect_uri, expires_at, used_at
                        FROM steam_link_attempts WHERE state_hash = ?
                        """,
                        (rs, row) -> new Attempt(
                                rs.getObject("id", UUID.class),
                                rs.getObject("user_id", UUID.class),
                                rs.getString("app_redirect_uri"),
                                rs.getTimestamp("expires_at").toInstant(),
                                rs.getTimestamp("used_at") != null),
                        sha256(state))
                .stream().findFirst().orElse(null);
        if (attempt == null) {
            return redirect(defaultAppRedirect, ErrorCode.STEAM_LINK_INVALID);
        }
        if (!isAvailable()) {
            return redirect(attempt.appRedirect(), ErrorCode.STEAM_UNAVAILABLE);
        }
        try {
            consume(attempt);
            if ("cancel".equals(single(query, "openid.mode"))) {
                return withQuery(attempt.appRedirect(), "status=cancelled");
            }
            Map<String, String> fields = checkLocally(query, state);
            String nonce = fields.get("openid.response_nonce");
            if (nonceSeen(nonce)) {
                throw new SteamLinkException(ErrorCode.STEAM_LINK_INVALID, "response nonce already used");
            }
            if (!verifier.isAuthentic(fields)) {
                throw new SteamLinkException(ErrorCode.STEAM_VERIFICATION_FAILED, "Steam did not confirm the response");
            }
            recordNonce(nonce);
            Matcher claimed = SteamOpenId.CLAIMED_ID.matcher(fields.get("openid.claimed_id"));
            if (!claimed.matches()) {
                throw new SteamLinkException(ErrorCode.STEAM_LINK_INVALID, "claimed id");
            }
            link(attempt.userId(), claimed.group(1));
            return withQuery(attempt.appRedirect(), "status=linked");
        } catch (SteamLinkException failure) {
            log.info("Steam link {} rejected: {}", attempt.id(), failure.getMessage());
            return redirect(attempt.appRedirect(), failure.code());
        }
    }

    private void consume(Attempt attempt) {
        if (attempt.used()) {
            throw new SteamLinkException(ErrorCode.STEAM_LINK_INVALID, "link attempt already used");
        }
        Instant now = clock.instant();
        if (!attempt.expiresAt().isAfter(now)) {
            jdbcTemplate.update("UPDATE steam_link_attempts SET used_at = ? WHERE id = ? AND used_at IS NULL",
                    Timestamp.from(now), attempt.id());
            throw new SteamLinkException(ErrorCode.STEAM_LINK_EXPIRED, "link attempt expired");
        }
        int consumed = jdbcTemplate.update("""
                UPDATE steam_link_attempts SET used_at = ?
                WHERE id = ? AND used_at IS NULL AND expires_at > ?
                """, Timestamp.from(now), attempt.id(), Timestamp.from(now));
        if (consumed != 1) {
            throw new SteamLinkException(ErrorCode.STEAM_LINK_INVALID, "link attempt already used");
        }
    }

    /** Checks everything that can be checked without Steam. Returns the {@code openid.*} fields. */
    private Map<String, String> checkLocally(MultiValueMap<String, String> query, String state) {
        Map<String, String> fields = new LinkedHashMap<>();
        for (Map.Entry<String, List<String>> entry : query.entrySet()) {
            if (!entry.getKey().startsWith("openid.")) {
                continue;
            }
            if (entry.getValue().size() != 1 || entry.getValue().get(0) == null) {
                throw invalid("repeated field " + entry.getKey());
            }
            fields.put(entry.getKey(), entry.getValue().get(0));
        }
        require(SteamOpenId.NS.equals(fields.get("openid.ns")), "namespace");
        require("id_res".equals(fields.get("openid.mode")), "mode");
        require(verifier.endpoint().toString().equals(fields.get("openid.op_endpoint")), "op_endpoint");
        require(returnTo(state).equals(fields.get("openid.return_to")), "return_to");
        String claimedId = fields.get("openid.claimed_id");
        require(claimedId != null && SteamOpenId.CLAIMED_ID.matcher(claimedId).matches(), "claimed_id");
        require(claimedId.equals(fields.get("openid.identity")), "identity");
        require(notBlank(fields.get("openid.assoc_handle")), "assoc_handle");
        require(notBlank(fields.get("openid.sig")), "sig");
        String signed = fields.get("openid.signed");
        require(notBlank(signed), "signed");
        Set<String> signedFields = Arrays.stream(signed.split(",")).map(String::strip).collect(Collectors.toSet());
        require(signedFields.containsAll(SteamOpenId.REQUIRED_SIGNED_FIELDS), "signed fields");
        for (String name : signedFields) {
            require(fields.containsKey("openid." + name), "signed field missing: " + name);
        }
        checkNonceFreshness(fields.get("openid.response_nonce"));
        return fields;
    }

    private void checkNonceFreshness(String nonce) {
        require(nonce != null && nonce.length() <= 255, "response_nonce");
        Matcher matcher = NONCE.matcher(nonce);
        require(matcher.matches(), "response_nonce format");
        Instant issued;
        try {
            issued = Instant.parse(matcher.group(1));
        } catch (DateTimeParseException exception) {
            throw invalid("response_nonce time");
        }
        Instant now = clock.instant();
        require(!issued.isBefore(now.minus(nonceMaxAge)), "response_nonce too old");
        require(!issued.isAfter(now.plus(NONCE_FUTURE_SKEW)), "response_nonce in the future");
    }

    private boolean nonceSeen(String nonce) {
        Integer seen = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM steam_openid_nonces WHERE nonce = ?", Integer.class, nonce);
        return seen != null && seen > 0;
    }

    private void recordNonce(String nonce) {
        Instant now = clock.instant();
        try {
            transactions.executeWithoutResult(status -> {
                // Nonces older than the accepted age are rejected anyway, so they need not be kept.
                jdbcTemplate.update("DELETE FROM steam_openid_nonces WHERE seen_at < ?",
                        Timestamp.from(now.minus(nonceMaxAge).minus(NONCE_FUTURE_SKEW).minus(Duration.ofHours(1))));
                jdbcTemplate.update("INSERT INTO steam_openid_nonces (nonce, seen_at) VALUES (?, ?)",
                        nonce, Timestamp.from(now));
            });
        } catch (DuplicateKeyException exception) {
            throw invalid("response nonce already used");
        }
    }

    private void link(UUID userId, String steamId) {
        try {
            transactions.executeWithoutResult(status -> {
                Optional<String> current = linkedSteamId(userId);
                if (current.isPresent()) {
                    if (current.get().equals(steamId)) {
                        return;
                    }
                    throw new SteamLinkException(ErrorCode.STEAM_ALREADY_LINKED, "user already has a Steam account");
                }
                jdbcTemplate.update("INSERT INTO steam_accounts (user_id, steam_id, linked_at) VALUES (?, ?, ?)",
                        userId, steamId, Timestamp.from(clock.instant()));
            });
        } catch (DuplicateKeyException exception) {
            if (linkedSteamId(userId).filter(steamId::equals).isPresent()) {
                return;
            }
            boolean usedByOther = !jdbcTemplate.queryForList(
                    "SELECT user_id FROM steam_accounts WHERE steam_id = ? AND user_id <> ?",
                    UUID.class, steamId, userId).isEmpty();
            throw new SteamLinkException(
                    usedByOther ? ErrorCode.STEAM_ACCOUNT_IN_USE : ErrorCode.STEAM_ALREADY_LINKED,
                    "Steam account conflict");
        }
    }

    private String allowedAppRedirect(String requested) {
        if (requested == null || requested.isBlank()) {
            return defaultAppRedirect;
        }
        String candidate = requested.strip();
        boolean allowed = candidate.length() <= 300
                && APP_REDIRECT.matcher(candidate).matches()
                && allowedAppRedirectPrefixes.stream().anyMatch(candidate::startsWith);
        if (!allowed) {
            throw new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.STEAM_REDIRECT_NOT_ALLOWED);
        }
        return candidate;
    }

    private String returnTo(String state) {
        return publicBaseUrl + SteamOpenId.RETURN_PATH + "?state=" + state;
    }

    static String profileUrl(String steamId) {
        return "https://steamcommunity.com/profiles/" + steamId;
    }

    private static URI redirect(String appRedirect, ErrorCode code) {
        return withQuery(appRedirect, "status=error&code=" + code.name());
    }

    private static URI withQuery(String appRedirect, String query) {
        return URI.create(appRedirect + (appRedirect.contains("?") ? "&" : "?") + query);
    }

    private static String single(MultiValueMap<String, String> query, String name) {
        List<String> values = query.get(name);
        return values == null || values.size() != 1 ? null : values.get(0);
    }

    private static void require(boolean condition, String what) {
        if (!condition) {
            throw invalid(what);
        }
    }

    private static SteamLinkException invalid(String what) {
        return new SteamLinkException(ErrorCode.STEAM_LINK_INVALID, "invalid " + what);
    }

    private static boolean notBlank(String value) {
        return value != null && !value.isBlank();
    }

    private static String normalizeBaseUrl(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String trimmed = value.strip();
        while (trimmed.endsWith("/")) {
            trimmed = trimmed.substring(0, trimmed.length() - 1);
        }
        URI uri = URI.create(trimmed);
        if (!("https".equals(uri.getScheme()) || "http".equals(uri.getScheme())) || uri.getHost() == null
                || uri.getRawQuery() != null || uri.getRawFragment() != null) {
            throw new IllegalStateException("APP_PUBLIC_BASE_URL must be an http(s) URL without query, e.g. https://api.example.com");
        }
        return trimmed;
    }

    private static String encode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8);
    }

    private static String sha256(String value) {
        try {
            return HexFormat.of().formatHex(
                    MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 is required by the Java runtime", exception);
        }
    }

    private record Attempt(UUID id, UUID userId, String appRedirect, Instant expiresAt, boolean used) {
    }
}
