package app.ekipa.api.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.ekipa.api.EkipaApiApplication;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.mock.env.MockEnvironment;

/** T08: production refuses to start with default or missing secrets, and says which variable to fix. */
class ProductionSecretsCheckTest {
    private static final String STRONG_DB_PASSWORD = "k3P9-vQ2x-Lm7w-Z8rT-4hNa";
    private static final String STRONG_TOKEN = "0123456789abcdefghijklmnopqrstuvwxyzABCD";

    private static MockEnvironment validProduction() {
        return new MockEnvironment()
                .withProperty("spring.datasource.url", "jdbc:postgresql://db.internal:5432/ekipa?sslmode=require")
                .withProperty("spring.datasource.username", "ekipa_app")
                .withProperty("spring.datasource.password", STRONG_DB_PASSWORD);
    }

    @Test
    void realSecretsPass() {
        assertThat(ProductionSecretsCheck.problems(validProduction())).isEmpty();
        assertThat(ProductionSecretsCheck.problems(validProduction()
                .withProperty("app.check-in.token-secret", STRONG_TOKEN)
                .withProperty("app.monitoring.metrics-token", STRONG_TOKEN)
                .withProperty("app.faceit.api-key", "faceit-server-key")
                .withProperty("app.mail.provider", "smtp")
                .withProperty("spring.mail.password", "smtp-password-from-provider"))).isEmpty();
    }

    @Test
    void missingDatabaseSettingsAreRefused() {
        assertThat(ProductionSecretsCheck.problems(new MockEnvironment())).containsExactly(
                "DATABASE_URL is not set.",
                "DATABASE_USERNAME is not set.",
                "DATABASE_PASSWORD is not set.");
    }

    @Test
    void defaultWeakAndPlaceholderDatabasePasswordsAreRefused() {
        for (String password : List.of("ekipa", "postgres", "Password", "CHANGE_ME", "changeme")) {
            assertThat(ProductionSecretsCheck.problems(validProduction()
                    .withProperty("spring.datasource.password", password)))
                    .as(password)
                    .containsExactly("DATABASE_PASSWORD is a default or placeholder value.");
        }
        assertThat(ProductionSecretsCheck.problems(validProduction()
                .withProperty("spring.datasource.password", "short-pass")))
                .containsExactly("DATABASE_PASSWORD must be at least 16 characters.");
    }

    @Test
    void placeholderConnectionSettingsAreRefused() {
        assertThat(ProductionSecretsCheck.problems(validProduction()
                .withProperty("spring.datasource.url", "jdbc:postgresql://CHANGE_ME_DATABASE_HOST:5432/ekipa")
                .withProperty("spring.datasource.username", "CHANGE_ME")))
                .containsExactly(
                        "DATABASE_URL still contains the placeholder value.",
                        "DATABASE_USERNAME still contains the placeholder value.");
    }

    @Test
    void optionalSecretsMayBeEmptyButNotPlaceholdersOrTooShort() {
        assertThat(ProductionSecretsCheck.problems(validProduction()
                .withProperty("app.check-in.token-secret", "CHANGE_ME")
                .withProperty("app.monitoring.metrics-token", "too-short")
                .withProperty("app.faceit.api-key", "<faceit key>")
                .withProperty("spring.mail.password", "change-me")))
                .containsExactly(
                        "APP_CHECKIN_TOKEN_SECRET is still the placeholder value; set a real one or leave it empty.",
                        "APP_METRICS_TOKEN must be at least 32 characters.",
                        "APP_FACEIT_API_KEY is still the placeholder value; set a real one or leave it empty.",
                        "SMTP_PASSWORD is still the placeholder value; set a real one or leave it empty.");
    }

    @Test
    void smtpWithoutPasswordAndTheDevelopmentCheckInSecretAreRefused() {
        assertThat(ProductionSecretsCheck.problems(validProduction()
                .withProperty("app.mail.provider", "smtp")
                .withProperty("app.check-in.allow-ephemeral-secret", "true")))
                .containsExactly(
                        "SMTP_PASSWORD is not set although APP_MAIL_PROVIDER=smtp.",
                        "app.check-in.allow-ephemeral-secret is a development setting and must be false.");
        // An SMTP relay without authentication needs no password.
        assertThat(ProductionSecretsCheck.problems(validProduction()
                .withProperty("app.mail.provider", "smtp")
                .withProperty("spring.mail.properties[mail.smtp.auth]", "false"))).isEmpty();
    }

    // ---- The real application ------------------------------------------------------------------------------

    private static SpringApplicationBuilder application() {
        return new SpringApplicationBuilder(EkipaApiApplication.class).web(WebApplicationType.NONE);
    }

    @Test
    void theServerRefusesToStartWithoutADatabasePassword() {
        // No profile given: production is the default profile (application.yml).
        assertThatThrownBy(() -> application().run(
                "--DATABASE_URL=jdbc:h2:mem:ekipa-refuse-missing;MODE=PostgreSQL",
                "--DATABASE_USERNAME=sa"))
                .hasStackTraceContaining("Production start refused")
                .hasStackTraceContaining("DATABASE_PASSWORD is not set.");
    }

    @Test
    void theServerRefusesToStartWithTheDevelopmentPasswordAndNeverPrintsIt() {
        assertThatThrownBy(() -> application().profiles("prod").run(
                "--DATABASE_URL=jdbc:h2:mem:ekipa-refuse-default;MODE=PostgreSQL",
                "--DATABASE_USERNAME=sa",
                "--DATABASE_PASSWORD=ekipa",
                "--APP_CHECKIN_TOKEN_SECRET=CHANGE_ME-and-some-more-characters-here"))
                .hasStackTraceContaining("DATABASE_PASSWORD is a default or placeholder value.")
                .hasStackTraceContaining("APP_CHECKIN_TOKEN_SECRET is still the placeholder value")
                .satisfies(failure -> assertThat(stackTrace(failure))
                        .doesNotContain("=ekipa")
                        .doesNotContain("and-some-more-characters-here"));
    }

    private static String stackTrace(Throwable failure) {
        java.io.StringWriter out = new java.io.StringWriter();
        failure.printStackTrace(new java.io.PrintWriter(out));
        return out.toString();
    }
}
