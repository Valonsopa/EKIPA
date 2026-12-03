package app.ekipa.api.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import app.ekipa.api.support.TestApi;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

/** AC-23: the switch alone cannot turn identity verification on; it also needs an approved provider. */
class IdentityVerificationSwitchTest {
    @Test
    void availableOnlyWhenTheSwitchIsOnAndAProviderIsIntegrated() {
        assertThat(new IdentityVerificationService(false, () -> true).isAvailable()).isFalse();
        assertThat(new IdentityVerificationService(true, new DisabledIdentityVerificationProvider()).isAvailable())
                .isFalse();
        assertThat(new IdentityVerificationService(true, () -> true).isAvailable()).isTrue();
        assertThatThrownBy(() -> new IdentityVerificationService(false, () -> true).requireAvailable())
                .isInstanceOfSatisfying(ApiException.class,
                        failure -> assertThat(failure.code()).isEqualTo(ErrorCode.IDENTITY_VERIFICATION_UNAVAILABLE));
    }

    @Nested
    @SpringBootTest
    @AutoConfigureMockMvc
    @ActiveProfiles("test")
    @TestPropertySource(properties = "app.identity-verification.enabled=true")
    class SwitchedOnWithoutProvider {
        @Autowired private MockMvc mockMvc;
        @Autowired private ObjectMapper objectMapper;
        @Autowired private JdbcTemplate jdbcTemplate;
        @Autowired private IdentityVerificationService service;

        @Test
        void stillAnswersNotAvailable() throws Exception {
            assertThat(service.isEnabled()).isTrue();
            assertThat(service.isAvailable()).isFalse();
            TestApi.User user = new TestApi(mockMvc, objectMapper, jdbcTemplate).verifiedUser("identity_on");
            mockMvc.perform(post("/v1/me/identity-verification").header("Authorization", user.bearer()))
                    .andExpect(status().isServiceUnavailable())
                    .andExpect(jsonPath("$.code").value("IDENTITY_VERIFICATION_UNAVAILABLE"));
        }
    }
}
