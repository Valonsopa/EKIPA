package app.ekipa.api.security;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.config.BeanFactoryPostProcessor;
import org.springframework.beans.factory.config.ConfigurableListableBeanFactory;
import org.springframework.context.EnvironmentAware;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

/**
 * Production refuses to start with missing or default secrets (T08). It runs before any other bean is created, so
 * the server stops before it connects to the database, and the message names the environment variables to fix
 * without ever printing their values.
 *
 * <p>Required: {@code DATABASE_URL}, {@code DATABASE_USERNAME} and a real {@code DATABASE_PASSWORD} (at least
 * {@value #MIN_DATABASE_PASSWORD_LENGTH} characters, not a well-known default). Optional secrets may stay unset
 * (their feature then reports itself as unavailable), but when set they must not be the placeholder from
 * {@code infra/.env.example} and must be long enough. The development-only random check-in secret is refused.
 */
@Component
@Profile("prod")
public class ProductionSecretsCheck implements BeanFactoryPostProcessor, EnvironmentAware {
    /** PROPOSED: managed PostgreSQL providers generate far longer passwords; 16 rules out typed defaults. */
    static final int MIN_DATABASE_PASSWORD_LENGTH = 16;
    static final int MIN_TOKEN_LENGTH = 32;
    private static final Set<String> WELL_KNOWN_PASSWORDS = Set.of(
            "ekipa", "postgres", "password", "secret", "admin", "root", "changeme", "change-me", "change_me",
            "123456", "12345678", "test", "letmein", "qwerty");
    /** infra/.env.example marks every value to fill in with CHANGE_ME. */
    private static final List<String> PLACEHOLDER_MARKERS = List.of(
            "change_me", "change-me", "changeme", "replace_me", "replace-me", "<", ">");
    private static final Logger log = LoggerFactory.getLogger(ProductionSecretsCheck.class);

    private Environment environment;

    @Override
    public void setEnvironment(Environment environment) {
        this.environment = environment;
    }

    @Override
    public void postProcessBeanFactory(ConfigurableListableBeanFactory beanFactory) {
        List<String> problems = problems(environment);
        if (!problems.isEmpty()) {
            throw new IllegalStateException("Production start refused: missing or default secrets. "
                    + String.join(" ", problems)
                    + " Set them in the server environment (see infra/.env.example and docs/runbooks/deploy.md).");
        }
        warnAboutLoggingProviders(environment);
    }

    /** Everything wrong with the secrets in {@code environment}; empty when production may start. */
    public static List<String> problems(Environment environment) {
        List<String> problems = new ArrayList<>();
        requireSet(environment, "spring.datasource.url", "DATABASE_URL", problems);
        requireSet(environment, "spring.datasource.username", "DATABASE_USERNAME", problems);

        String databasePassword = value(environment, "spring.datasource.password");
        if (databasePassword.isEmpty()) {
            problems.add("DATABASE_PASSWORD is not set.");
        } else if (WELL_KNOWN_PASSWORDS.contains(databasePassword.toLowerCase(Locale.ROOT))
                || isPlaceholder(databasePassword)) {
            problems.add("DATABASE_PASSWORD is a default or placeholder value.");
        } else if (databasePassword.length() < MIN_DATABASE_PASSWORD_LENGTH) {
            problems.add("DATABASE_PASSWORD must be at least " + MIN_DATABASE_PASSWORD_LENGTH + " characters.");
        }

        optionalToken(environment, "app.check-in.token-secret", "APP_CHECKIN_TOKEN_SECRET", MIN_TOKEN_LENGTH,
                problems);
        optionalToken(environment, "app.monitoring.metrics-token", "APP_METRICS_TOKEN", MIN_TOKEN_LENGTH, problems);
        optionalToken(environment, "app.faceit.api-key", "APP_FACEIT_API_KEY", 1, problems);
        optionalToken(environment, "spring.mail.password", "SMTP_PASSWORD", 1, problems);

        if ("smtp".equalsIgnoreCase(value(environment, "app.mail.provider"))
                && environment.getProperty("spring.mail.properties[mail.smtp.auth]", Boolean.class, true)
                && value(environment, "spring.mail.password").isEmpty()) {
            problems.add("SMTP_PASSWORD is not set although APP_MAIL_PROVIDER=smtp.");
        }
        if (environment.getProperty("app.check-in.allow-ephemeral-secret", Boolean.class, false)) {
            problems.add("app.check-in.allow-ephemeral-secret is a development setting and must be false.");
        }
        return problems;
    }

    private static void requireSet(Environment environment, String property, String variable, List<String> problems) {
        String value = value(environment, property);
        if (value.isEmpty()) {
            problems.add(variable + " is not set.");
        } else if (isPlaceholder(value)) {
            problems.add(variable + " still contains the placeholder value.");
        }
    }

    private static void optionalToken(
            Environment environment, String property, String variable, int minLength, List<String> problems) {
        String token = value(environment, property);
        if (token.isEmpty()) {
            return;
        }
        if (isPlaceholder(token)) {
            problems.add(variable + " is still the placeholder value; set a real one or leave it empty.");
        } else if (token.length() < minLength) {
            problems.add(variable + " must be at least " + minLength + " characters.");
        }
    }

    private static boolean isPlaceholder(String value) {
        String lower = value.toLowerCase(Locale.ROOT);
        return PLACEHOLDER_MARKERS.stream().anyMatch(lower::contains);
    }

    private static String value(Environment environment, String property) {
        String value;
        try {
            value = environment.getProperty(property);
        } catch (IllegalArgumentException unresolvedPlaceholder) {
            // A ${VARIABLE} without a default whose variable is not set.
            return "";
        }
        return value == null ? "" : value.trim();
    }

    private static void warnAboutLoggingProviders(Environment environment) {
        for (String property : List.of("app.mail.provider", "app.sms.provider")) {
            if ("logging".equalsIgnoreCase(value(environment, property))) {
                log.warn("{}=logging writes one-time codes to the log; use it only on a test server", property);
            }
        }
    }
}
