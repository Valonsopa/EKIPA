package app.ekipa.api.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.ekipa.api.support.MutableClock;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = {
        "DATABASE_URL=jdbc:h2:mem:ekipa-phone-otp;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
        "DATABASE_USERNAME=sa",
        "DATABASE_PASSWORD=",
        "app.sms.provider=logging"
})
class PhoneOtpControllerTest {
    private static final Instant START = Instant.parse("2026-12-01T10:00:00Z");
    private static final String PHONE = "+38970123456";

    @TestConfiguration
    static class TestBeans {
        @Bean
        @Primary
        MutableClock testClock() {
            return new MutableClock(START);
        }

        @Bean
        @Primary
        CapturingSmsSender capturingSmsSender() {
            return new CapturingSmsSender();
        }
    }

    /** Records each code that would have been sent, so tests can use the real code. */
    static final class CapturingSmsSender implements SmsSender {
        final List<String> codes = new ArrayList<>();

        @Override
        public boolean isAvailable() {
            return true;
        }

        @Override
        public void sendCode(String phone, String code) {
            codes.add(code);
        }

        String lastCode() {
            return codes.getLast();
        }
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private MutableClock clock;

    @Autowired
    private CapturingSmsSender smsSender;

    @Autowired
    private Clock injectedClock;

    @BeforeEach
    void reset() {
        jdbcTemplate.update("DELETE FROM phone_otp_challenges");
        clock.set(START);
        smsSender.codes.clear();
    }

    @Test
    void usesTheTestClockAndCapturingSender() {
        assertThat(injectedClock).isSameAs(clock);
    }

    @Test
    void storesOnlyAHashOfTheCode() throws Exception {
        start().andExpect(status().isAccepted());
        String code = smsSender.lastCode();

        String hash = jdbcTemplate.queryForObject(
                "SELECT code_hash FROM phone_otp_challenges WHERE phone_normalized = ?",
                String.class, PHONE);
        assertThat(code).matches("[0-9]{6}");
        assertThat(hash).isNotEqualTo(code).hasSize(64).isEqualTo(TokenHasher.hash(code));
    }

    @Test
    void correctCodeVerifiesOnceAndDeletesTheChallenge() throws Exception {
        start().andExpect(status().isAccepted());
        String code = smsSender.lastCode();

        verify(code)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verified").value(true));
        assertThat(challengeCount()).isZero();

        verify(code)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("PHONE_CODE_INVALID"));
    }

    @Test
    void correctCodeIsRejectedAfterTenMinutes() throws Exception {
        start().andExpect(status().isAccepted());
        String code = smsSender.lastCode();

        clock.advance(Duration.ofMinutes(10));
        verify(code)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("PHONE_CODE_INVALID"));

        clock.set(START.plus(Duration.ofMinutes(9)).plusSeconds(59));
        verify(code)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verified").value(true));
    }

    @Test
    void correctCodeIsRejectedAfterFiveWrongAttempts() throws Exception {
        start().andExpect(status().isAccepted());
        String code = smsSender.lastCode();
        String wrong = wrongCodeFor(code);

        for (int attempt = 0; attempt < 5; attempt++) {
            verify(wrong)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("PHONE_CODE_INVALID"));
        }
        assertThat(attempts()).isEqualTo(5);

        verify(code)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("PHONE_CODE_INVALID"));
        assertThat(attempts()).isEqualTo(5);
    }

    @Test
    void fourWrongAttemptsStillAllowTheCorrectCode() throws Exception {
        start().andExpect(status().isAccepted());
        String code = smsSender.lastCode();
        for (int attempt = 0; attempt < 4; attempt++) {
            verify(wrongCodeFor(code)).andExpect(status().isBadRequest());
        }

        verify(code).andExpect(status().isOk());
    }

    @Test
    void newCodeIsRateLimitedForOneMinuteThenResetsAttempts() throws Exception {
        start().andExpect(status().isAccepted());
        String firstCode = smsSender.lastCode();
        for (int attempt = 0; attempt < 5; attempt++) {
            verify(wrongCodeFor(firstCode)).andExpect(status().isBadRequest());
        }

        clock.advance(Duration.ofSeconds(59));
        start()
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("SMS_RATE_LIMITED"));
        assertThat(smsSender.codes).hasSize(1);

        clock.advance(Duration.ofSeconds(1));
        start().andExpect(status().isAccepted());
        assertThat(smsSender.codes).hasSize(2);
        assertThat(attempts()).isZero();
        assertThat(challengeCount()).isEqualTo(1);

        String secondCode = smsSender.lastCode();
        if (!secondCode.equals(firstCode)) {
            verify(firstCode).andExpect(status().isBadRequest());
        }
        verify(secondCode)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verified").value(true));
    }

    private ResultActions start() throws Exception {
        return mockMvc.perform(post("/v1/auth/phone/start")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"phone\":\"" + PHONE + "\"}"));
    }

    private ResultActions verify(String code) throws Exception {
        return mockMvc.perform(post("/v1/auth/phone/verify")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"phone\":\"" + PHONE + "\",\"code\":\"" + code + "\"}"));
    }

    private static String wrongCodeFor(String code) {
        return code.equals("000000") ? "111111" : "000000";
    }

    private int challengeCount() {
        return jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM phone_otp_challenges WHERE phone_normalized = ?", Integer.class, PHONE);
    }

    private int attempts() {
        return jdbcTemplate.queryForObject(
                "SELECT attempts FROM phone_otp_challenges WHERE phone_normalized = ?", Integer.class, PHONE);
    }
}
