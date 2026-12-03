package app.ekipa.api.esports;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.ekipa.api.support.TestApi;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.Map;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/**
 * AC-21: Steam linking through Steam's official OpenID 2.0 sign-in. Steam is replaced by a local fake that is
 * reached over real HTTP and answers check_authentication by checking its own signature.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SteamLinkControllerTest {
    private static final String BASE_URL = "http://api.ekipa.test";
    private static final java.util.concurrent.atomic.AtomicLong NEXT_STEAM_ID = new java.util.concurrent.atomic.AtomicLong();
    private static final FakeSteamOpenId STEAM = new FakeSteamOpenId();

    @DynamicPropertySource
    static void steam(DynamicPropertyRegistry registry) {
        registry.add("app.public-base-url", () -> BASE_URL + "/");
        registry.add("app.steam.openid-endpoint", STEAM::endpoint);
        registry.add("app.steam.http-timeout", () -> "PT1S");
    }

    @AfterAll
    static void stopSteam() {
        STEAM.close();
    }

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;
    private TestApi api;
    /** Fresh Steam accounts per test, because all tests share one database. */
    private final String steamA = nextSteamId();
    private final String steamB = nextSteamId();

    @BeforeEach
    void setUp() {
        api = new TestApi(mockMvc, objectMapper, jdbcTemplate);
        STEAM.reset();
    }

    @Test
    void startReturnsSteamsOfficialSignInUrlWithASingleUseReturnUrl() throws Exception {
        TestApi.User user = api.verifiedUser("steam_start");
        MvcResult result = mockMvc.perform(post("/v1/me/steam/link").header("Authorization", user.bearer()))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.expiresAt").isNotEmpty())
                .andReturn();
        String authUrl = api.json(result).get("authUrl").asText();
        assertThat(authUrl).startsWith(STEAM.endpoint() + "?");
        Map<String, String> query = FakeSteamOpenId.queryOf(authUrl);
        assertThat(query).containsEntry("openid.ns", "http://specs.openid.net/auth/2.0")
                .containsEntry("openid.mode", "checkid_setup")
                .containsEntry("openid.identity", "http://specs.openid.net/auth/2.0/identifier_select")
                .containsEntry("openid.claimed_id", "http://specs.openid.net/auth/2.0/identifier_select")
                .containsEntry("openid.realm", BASE_URL + "/");
        assertThat(query.get("openid.return_to")).matches(
                java.util.regex.Pattern.quote(BASE_URL + "/v1/steam/openid/return?state=") + "[A-Za-z0-9_-]{43}");
        // Never a password: the user signs in on Steam's own page only.
        assertThat(authUrl.toLowerCase()).doesNotContain("password");
        // Only the hash of the state is stored.
        String state = stateOf(query.get("openid.return_to"));
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM steam_link_attempts WHERE state_hash = ?", Integer.class, state)).isZero();
        String stateHash = java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256")
                .digest(state.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM steam_link_attempts WHERE state_hash = ? AND user_id = ? AND used_at IS NULL",
                Integer.class, stateHash, user.id())).isOne();

        mockMvc.perform(get("/v1/me/steam").header("Authorization", user.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.available").value(true))
                .andExpect(jsonPath("$.linked").value(false))
                .andExpect(jsonPath("$.steamId").doesNotExist());
    }

    @Test
    void verifiedAssertionLinksTheSteamAccountAfterSteamConfirmsIt() throws Exception {
        TestApi.User user = api.verifiedUser("steam_ok");
        String returnTo = start(user, "ekipa://steam-link");
        Map<String, String> assertion = STEAM.positiveAssertion(returnTo, steamA);

        steamReturn(returnTo, assertion)
                .andExpect(status().isFound())
                .andExpect(header().string("Location", "ekipa://steam-link?status=linked"))
                .andExpect(header().string("Cache-Control", "no-store"));

        // Steam was asked once, with every field echoed unchanged and only the mode switched.
        assertThat(STEAM.checkAuthenticationCalls()).hasSize(1);
        Map<String, String> sent = STEAM.checkAuthenticationCalls().get(0);
        Map<String, String> expected = new LinkedHashMap<>(assertion);
        expected.put("openid.mode", "check_authentication");
        assertThat(sent).isEqualTo(expected);

        mockMvc.perform(get("/v1/me/steam").header("Authorization", user.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.linked").value(true))
                .andExpect(jsonPath("$.steamId").value(steamA))
                .andExpect(jsonPath("$.profileUrl").value("https://steamcommunity.com/profiles/" + steamA))
                .andExpect(jsonPath("$.linkedAt").isNotEmpty());
    }

    @Test
    void replayingTheSameResponseIsRejectedWithoutAskingSteamAgain() throws Exception {
        TestApi.User user = api.verifiedUser("steam_replay");
        String returnTo = start(user, null);
        Map<String, String> assertion = STEAM.positiveAssertion(returnTo, steamA);
        steamReturn(returnTo, assertion).andExpect(header().string("Location", "ekipa://steam-link?status=linked"));
        mockMvc.perform(delete("/v1/me/steam").header("Authorization", user.bearer()))
                .andExpect(status().isNoContent());

        steamReturn(returnTo, assertion)
                .andExpect(status().isFound())
                .andExpect(header().string("Location", "ekipa://steam-link?status=error&code=STEAM_LINK_INVALID"));
        assertThat(STEAM.checkAuthenticationCalls()).hasSize(1);
        assertThat(linkedSteamId(user)).isNull();
    }

    @Test
    void aReusedResponseNonceIsRejectedEvenForANewLinkAttempt() throws Exception {
        TestApi.User first = api.verifiedUser("steam_nonce1");
        TestApi.User second = api.verifiedUser("steam_nonce2");
        String nonce = FakeSteamOpenId.nonce(Instant.now());
        String firstReturn = start(first, null);
        steamReturn(firstReturn, STEAM.positiveAssertion(firstReturn, steamA, nonce))
                .andExpect(header().string("Location", "ekipa://steam-link?status=linked"));

        String secondReturn = start(second, null);
        steamReturn(secondReturn, STEAM.positiveAssertion(secondReturn, steamB, nonce))
                .andExpect(header().string("Location", "ekipa://steam-link?status=error&code=STEAM_LINK_INVALID"));
        assertThat(STEAM.checkAuthenticationCalls()).hasSize(1);
        assertThat(linkedSteamId(second)).isNull();
    }

    @Test
    void anOldResponseNonceIsRejectedBeforeAskingSteam() throws Exception {
        TestApi.User user = api.verifiedUser("steam_old");
        String returnTo = start(user, null);
        String oldNonce = FakeSteamOpenId.nonce(Instant.now().minus(10, ChronoUnit.MINUTES));
        steamReturn(returnTo, STEAM.positiveAssertion(returnTo, steamA, oldNonce))
                .andExpect(header().string("Location", "ekipa://steam-link?status=error&code=STEAM_LINK_INVALID"));

        String returnTo2 = start(user, null);
        steamReturn(returnTo2, STEAM.positiveAssertion(returnTo2, steamA, "not-a-nonce"))
                .andExpect(header().string("Location", "ekipa://steam-link?status=error&code=STEAM_LINK_INVALID"));
        assertThat(STEAM.checkAuthenticationCalls()).isEmpty();
        assertThat(linkedSteamId(user)).isNull();
    }

    @Test
    void aTamperedClaimedIdIsRejectedBecauseSteamDoesNotConfirmIt() throws Exception {
        TestApi.User user = api.verifiedUser("steam_tamper");
        String returnTo = start(user, null);
        Map<String, String> assertion = new LinkedHashMap<>(STEAM.positiveAssertion(returnTo, steamA));
        assertion.put("openid.claimed_id", "https://steamcommunity.com/openid/id/" + steamB);
        assertion.put("openid.identity", "https://steamcommunity.com/openid/id/" + steamB);

        steamReturn(returnTo, assertion)
                .andExpect(header().string("Location",
                        "ekipa://steam-link?status=error&code=STEAM_VERIFICATION_FAILED"));
        assertThat(STEAM.checkAuthenticationCalls()).hasSize(1);
        assertThat(linkedSteamId(user)).isNull();
    }

    @Test
    void aWrongReturnUrlIsRejectedBeforeAskingSteam() throws Exception {
        TestApi.User user = api.verifiedUser("steam_return");
        String returnTo = start(user, null);
        String otherReturnTo = start(user, null);

        // A genuine assertion for one attempt presented with another attempt's state.
        steamReturn(otherReturnTo, STEAM.positiveAssertion(returnTo, steamA))
                .andExpect(header().string("Location", "ekipa://steam-link?status=error&code=STEAM_LINK_INVALID"));

        // An assertion made for another site's return URL, carrying our state.
        String returnTo3 = start(user, null);
        String foreign = returnTo3.replace(BASE_URL, "https://evil.example");
        steamReturn(returnTo3, STEAM.positiveAssertion(foreign, steamA))
                .andExpect(header().string("Location", "ekipa://steam-link?status=error&code=STEAM_LINK_INVALID"));
        assertThat(STEAM.checkAuthenticationCalls()).isEmpty();
        assertThat(linkedSteamId(user)).isNull();
    }

    @Test
    void unsignedOrForeignFieldsAreRejectedBeforeAskingSteam() throws Exception {
        TestApi.User user = api.verifiedUser("steam_fields");

        String returnTo = start(user, null);
        Map<String, String> unsignedClaim = new LinkedHashMap<>(STEAM.positiveAssertion(returnTo, steamA));
        unsignedClaim.put("openid.signed", "signed,op_endpoint,identity,return_to,response_nonce,assoc_handle");
        expectInvalid(returnTo, STEAM.resign(unsignedClaim));

        String returnTo2 = start(user, null);
        Map<String, String> otherProvider = new LinkedHashMap<>(STEAM.positiveAssertion(returnTo2, steamA));
        otherProvider.put("openid.op_endpoint", "https://evil.example/openid/login");
        expectInvalid(returnTo2, STEAM.resign(otherProvider));

        String returnTo3 = start(user, null);
        Map<String, String> notSteamId = new LinkedHashMap<>(STEAM.positiveAssertion(returnTo3, steamA));
        notSteamId.put("openid.claimed_id", "https://evil.example/openid/id/" + steamA);
        notSteamId.put("openid.identity", "https://evil.example/openid/id/" + steamA);
        expectInvalid(returnTo3, STEAM.resign(notSteamId));

        String returnTo4 = start(user, null);
        Map<String, String> mismatch = new LinkedHashMap<>(STEAM.positiveAssertion(returnTo4, steamA));
        mismatch.put("openid.identity", "https://steamcommunity.com/openid/id/" + steamB);
        expectInvalid(returnTo4, STEAM.resign(mismatch));

        String returnTo5 = start(user, null);
        Map<String, String> noSignature = new LinkedHashMap<>(STEAM.positiveAssertion(returnTo5, steamA));
        noSignature.remove("openid.sig");
        expectInvalid(returnTo5, noSignature);

        String returnTo6 = start(user, null);
        Map<String, String> wrongMode = new LinkedHashMap<>(STEAM.positiveAssertion(returnTo6, steamA));
        wrongMode.put("openid.mode", "check_authentication");
        expectInvalid(returnTo6, wrongMode);

        assertThat(STEAM.checkAuthenticationCalls()).isEmpty();
        assertThat(linkedSteamId(user)).isNull();
    }

    @Test
    void anUnknownOrExpiredStateIsRejected() throws Exception {
        TestApi.User user = api.verifiedUser("steam_expired");
        String unknown = BASE_URL + "/v1/steam/openid/return?state=" + "A".repeat(43);
        steamReturn(unknown, STEAM.positiveAssertion(unknown, steamA))
                .andExpect(header().string("Location", "ekipa://steam-link?status=error&code=STEAM_LINK_INVALID"));

        String returnTo = start(user, null);
        jdbcTemplate.update("UPDATE steam_link_attempts SET expires_at = ? WHERE user_id = ?",
                java.sql.Timestamp.from(Instant.now().minusSeconds(1)), user.id());
        steamReturn(returnTo, STEAM.positiveAssertion(returnTo, steamA))
                .andExpect(header().string("Location", "ekipa://steam-link?status=error&code=STEAM_LINK_EXPIRED"));
        assertThat(STEAM.checkAuthenticationCalls()).isEmpty();
        assertThat(linkedSteamId(user)).isNull();
    }

    @Test
    void steamErrorsAndTimeoutsNeverLinkTheAccount() throws Exception {
        TestApi.User user = api.verifiedUser("steam_down");
        STEAM.behave(FakeSteamOpenId.Behaviour.HTTP_500);
        String returnTo = start(user, null);
        steamReturn(returnTo, STEAM.positiveAssertion(returnTo, steamA))
                .andExpect(header().string("Location",
                        "ekipa://steam-link?status=error&code=STEAM_VERIFICATION_FAILED"));

        STEAM.behave(FakeSteamOpenId.Behaviour.SLOW);
        String returnTo2 = start(user, null);
        steamReturn(returnTo2, STEAM.positiveAssertion(returnTo2, steamA))
                .andExpect(header().string("Location",
                        "ekipa://steam-link?status=error&code=STEAM_VERIFICATION_FAILED"));
        assertThat(STEAM.checkAuthenticationCalls()).hasSize(2);
        assertThat(linkedSteamId(user)).isNull();
    }

    @Test
    void aCancelledSignInLinksNothing() throws Exception {
        TestApi.User user = api.verifiedUser("steam_cancel");
        String returnTo = start(user, "ekipa://steam-link");
        steamReturn(returnTo, Map.of("openid.ns", "http://specs.openid.net/auth/2.0", "openid.mode", "cancel"))
                .andExpect(header().string("Location", "ekipa://steam-link?status=cancelled"));
        assertThat(linkedSteamId(user)).isNull();
    }

    @Test
    void oneSteamAccountPerUserAndOneUserPerSteamAccount() throws Exception {
        TestApi.User owner = api.verifiedUser("steam_owner");
        TestApi.User other = api.verifiedUser("steam_other");
        String returnTo = start(owner, null);
        steamReturn(returnTo, STEAM.positiveAssertion(returnTo, steamA))
                .andExpect(header().string("Location", "ekipa://steam-link?status=linked"));

        // The owner cannot start a second link while one is linked.
        mockMvc.perform(post("/v1/me/steam/link").header("Authorization", owner.bearer()))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("STEAM_ALREADY_LINKED"));

        // Another user cannot link the same Steam account.
        String otherReturn = start(other, null);
        steamReturn(otherReturn, STEAM.positiveAssertion(otherReturn, steamA))
                .andExpect(header().string("Location",
                        "ekipa://steam-link?status=error&code=STEAM_ACCOUNT_IN_USE"));
        assertThat(linkedSteamId(other)).isNull();

        // A link started before the first one finished cannot add a second Steam account either.
        TestApi.User racer = api.verifiedUser("steam_racer");
        String early = start(racer, null);
        String late = start(racer, null);
        steamReturn(early, STEAM.positiveAssertion(early, steamB))
                .andExpect(header().string("Location", "ekipa://steam-link?status=linked"));
        steamReturn(late, STEAM.positiveAssertion(late, nextSteamId()))
                .andExpect(header().string("Location",
                        "ekipa://steam-link?status=error&code=STEAM_ALREADY_LINKED"));
        assertThat(linkedSteamId(racer)).isEqualTo(steamB);

        // After unlinking, the Steam account is free for the other user.
        mockMvc.perform(delete("/v1/me/steam").header("Authorization", owner.bearer()))
                .andExpect(status().isNoContent());
        String again = start(other, null);
        steamReturn(again, STEAM.positiveAssertion(again, steamA))
                .andExpect(header().string("Location", "ekipa://steam-link?status=linked"));
        assertThat(linkedSteamId(other)).isEqualTo(steamA);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM steam_accounts WHERE steam_id = ?", Integer.class, steamA)).isOne();
    }

    @Test
    void theDatabaseRefusesASecondUserForTheSameSteamAccount() throws Exception {
        TestApi.User first = api.verifiedUser("steam_db1");
        TestApi.User second = api.verifiedUser("steam_db2");
        String shared = nextSteamId();
        jdbcTemplate.update("INSERT INTO steam_accounts (user_id, steam_id, linked_at) VALUES (?, ?, CURRENT_TIMESTAMP)",
                first.id(), shared);
        org.assertj.core.api.Assertions.assertThatThrownBy(() -> jdbcTemplate.update(
                        "INSERT INTO steam_accounts (user_id, steam_id, linked_at) VALUES (?, ?, CURRENT_TIMESTAMP)",
                        second.id(), shared))
                .isInstanceOf(org.springframework.dao.DuplicateKeyException.class);
        org.assertj.core.api.Assertions.assertThatThrownBy(() -> jdbcTemplate.update(
                        "INSERT INTO steam_accounts (user_id, steam_id, linked_at) VALUES (?, ?, CURRENT_TIMESTAMP)",
                        first.id(), nextSteamId()))
                .isInstanceOf(org.springframework.dao.DuplicateKeyException.class);
    }

    @Test
    void onlyAllowedAppAddressesAreAccepted() throws Exception {
        TestApi.User user = api.verifiedUser("steam_redirect");
        for (String address : new String[] {"https://evil.example/steam", "exp://192.168.1.2:8081/--/steam-link",
                "ekipa://steam-link#x", "javascript://alert"}) {
            mockMvc.perform(post("/v1/me/steam/link")
                            .header("Authorization", user.bearer())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of("appRedirectUri", address))))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("STEAM_REDIRECT_NOT_ALLOWED"));
        }
        String returnTo = start(user, "ekipa://settings/steam");
        steamReturn(returnTo, STEAM.positiveAssertion(returnTo, steamA))
                .andExpect(header().string("Location", "ekipa://settings/steam?status=linked"));
    }

    @Test
    void steamEndpointsNeedASignedInUserExceptTheReturnFromSteam() throws Exception {
        mockMvc.perform(post("/v1/me/steam/link")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/v1/me/steam")).andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/v1/me/steam")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/v1/steam/openid/return"))
                .andExpect(status().isFound())
                .andExpect(header().string("Location", "ekipa://steam-link?status=error&code=STEAM_LINK_INVALID"));
    }

    private void expectInvalid(String returnTo, Map<String, String> assertion) throws Exception {
        steamReturn(returnTo, assertion)
                .andExpect(header().string("Location", "ekipa://steam-link?status=error&code=STEAM_LINK_INVALID"));
    }

    /** Starts a link and returns the openid.return_to Steam was given. */
    private String start(TestApi.User user, String appRedirectUri) throws Exception {
        MockHttpServletRequestBuilder request = post("/v1/me/steam/link").header("Authorization", user.bearer());
        if (appRedirectUri != null) {
            request.contentType(MediaType.APPLICATION_JSON)
                    .content(objectMapper.writeValueAsString(Map.of("appRedirectUri", appRedirectUri)));
        }
        MvcResult result = mockMvc.perform(request).andExpect(status().isCreated()).andReturn();
        JsonNode body = api.json(result);
        return FakeSteamOpenId.queryOf(body.get("authUrl").asText()).get("openid.return_to");
    }

    /** The browser arriving at return_to with Steam's openid.* fields appended. */
    private org.springframework.test.web.servlet.ResultActions steamReturn(String returnTo, Map<String, String> fields)
            throws Exception {
        MockHttpServletRequestBuilder request = get("/v1/steam/openid/return").param("state", stateOf(returnTo));
        fields.forEach(request::param);
        return mockMvc.perform(request);
    }

    private static String nextSteamId() {
        return "7656119" + String.format("%010d", 8_000_000_000L + NEXT_STEAM_ID.incrementAndGet());
    }

    private static String stateOf(String returnTo) {
        return FakeSteamOpenId.queryOf(returnTo).get("state");
    }

    private String linkedSteamId(TestApi.User user) {
        return jdbcTemplate.queryForList("SELECT steam_id FROM steam_accounts WHERE user_id = ?", String.class, user.id())
                .stream().findFirst().orElse(null);
    }
}
