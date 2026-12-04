package app.ekipa.api.security;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Properties;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.config.YamlPropertiesFactoryBean;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.core.env.MapPropertySource;
import org.springframework.core.env.PropertySource;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.FileSystemResource;
import org.springframework.mock.env.MockEnvironment;

/**
 * T08: secrets come only from the environment. The shipped configuration holds no secret values or defaults, no
 * Java code carries a default for one, and the environment template only holds placeholders, which production
 * refuses until they are replaced.
 */
class SecretsFromEnvironmentTest {
    /**
     * Settings whose value is a secret, judged by the last part of the name (so {@code access-token-minutes} is not
     * one), plus the data source, whose URL may carry credentials.
     */
    private static final Pattern SECRET_NAME = Pattern.compile(
            "(?i).*password|.*secret|token|.*-token|.*api-key|.*apikey|.*private-key|.*credentials?");

    static boolean isSecretSetting(String key) {
        String lastPart = key.substring(key.lastIndexOf('.') + 1);
        // allow-ephemeral-secret is an on/off switch, not a secret.
        return key.startsWith("spring.datasource.")
                || (SECRET_NAME.matcher(lastPart).matches() && !lastPart.startsWith("allow-"));
    }
    /** An environment variable reference without a default (or with an empty one): ${NAME} or ${NAME:}. */
    private static final Pattern ENV_ONLY = Pattern.compile("\\$\\{[A-Z][A-Z0-9_]*:?}");
    private static final Path SOURCES = Path.of("src/main/java");
    private static final Path ENV_TEMPLATE = Path.of("../../infra/.env.example");

    private static Properties yaml(String resource) {
        YamlPropertiesFactoryBean factory = new YamlPropertiesFactoryBean();
        factory.setResources(new ClassPathResource(resource));
        Properties properties = factory.getObject();
        assertThat(properties).as(resource).isNotNull();
        return properties;
    }

    @Test
    void secretSettingsAreRecognised() {
        assertThat(List.of("spring.mail.password", "app.check-in.token-secret", "app.monitoring.metrics-token",
                "app.faceit.api-key", "spring.datasource.url")).allMatch(SecretsFromEnvironmentTest::isSecretSetting);
        assertThat(List.of("app.auth.access-token-minutes", "app.team-match.check-in-token-ttl", "app.mail.from",
                "app.check-in.allow-ephemeral-secret"))
                .noneMatch(SecretsFromEnvironmentTest::isSecretSetting);
    }

    @Test
    void sharedAndProductionConfigurationReadSecretsOnlyFromEnvironmentVariables() {
        for (String resource : List.of("application.yml", "application-prod.yml")) {
            Properties properties = yaml(resource);
            List<String> offenders = new ArrayList<>();
            for (String key : properties.stringPropertyNames()) {
                if (isSecretSetting(key)) {
                    String value = properties.getProperty(key);
                    if (!ENV_ONLY.matcher(value).matches()) {
                        offenders.add(key + " = " + value);
                    }
                }
            }
            assertThat(offenders).as(resource + ": secret settings with a value or default").isEmpty();
        }
        // The settings above really are there (the check is not vacuous).
        assertThat(yaml("application.yml").getProperty("spring.datasource.password")).isEqualTo("${DATABASE_PASSWORD:}");
        assertThat(yaml("application.yml").getProperty("app.check-in.token-secret"))
                .isEqualTo("${APP_CHECKIN_TOKEN_SECRET:}");
    }

    @Test
    void noJavaCodeHasADefaultForASecret() throws IOException {
        Pattern valueWithDefault = Pattern.compile("@Value\\(\"\\$\\{([^:}\"]+):([^}\"]*)}\"\\)");
        List<String> offenders = new ArrayList<>();
        int secretSettings = 0;
        try (Stream<Path> files = Files.walk(SOURCES)) {
            for (Path file : files.filter(path -> path.toString().endsWith(".java")).toList()) {
                Matcher matcher = valueWithDefault.matcher(Files.readString(file, StandardCharsets.UTF_8));
                while (matcher.find()) {
                    if (isSecretSetting(matcher.group(1))) {
                        secretSettings++;
                        if (!matcher.group(2).isEmpty()) {
                            offenders.add(file + ": " + matcher.group());
                        }
                    }
                }
            }
        }
        assertThat(secretSettings).as("secret @Value settings found").isGreaterThan(1);
        assertThat(offenders).isEmpty();
    }

    @Test
    void noKeyMaterialIsCheckedIn() throws IOException {
        Pattern keyMaterial = Pattern.compile("-----BEGIN [A-Z ]*PRIVATE KEY-----|AKIA[0-9A-Z]{16}");
        List<String> offenders = new ArrayList<>();
        for (Path root : List.of(SOURCES, Path.of("src/main/resources"), Path.of("../../infra"))) {
            try (Stream<Path> files = Files.walk(root)) {
                // A real infra/.env on an operator's machine is never read.
                for (Path file : files.filter(Files::isRegularFile)
                        .filter(path -> !path.getFileName().toString().equals(".env")).toList()) {
                    if (keyMaterial.matcher(Files.readString(file, StandardCharsets.ISO_8859_1)).find()) {
                        offenders.add(file.toString());
                    }
                }
            }
        }
        assertThat(offenders).isEmpty();
    }

    private static Map<String, Object> envTemplate() throws IOException {
        Map<String, Object> variables = new LinkedHashMap<>();
        for (String line : Files.readAllLines(ENV_TEMPLATE, StandardCharsets.UTF_8)) {
            String trimmed = line.trim();
            if (trimmed.isEmpty() || trimmed.startsWith("#")) {
                continue;
            }
            int equals = trimmed.indexOf('=');
            assertThat(equals).as("KEY=value line: " + line).isPositive();
            variables.put(trimmed.substring(0, equals), trimmed.substring(equals + 1));
        }
        return variables;
    }

    @Test
    void theEnvironmentTemplateOnlyHoldsPlaceholdersForSecrets() throws IOException {
        Map<String, Object> template = envTemplate();
        assertThat(template).containsKeys(
                "DATABASE_URL", "DATABASE_USERNAME", "DATABASE_PASSWORD", "APP_CHECKIN_TOKEN_SECRET",
                "APP_METRICS_TOKEN", "SMTP_PASSWORD", "APP_FACEIT_API_KEY", "APP_CORS_ALLOWED_ORIGINS");
        for (Map.Entry<String, Object> variable : template.entrySet()) {
            if (variable.getKey().matches(".*(PASSWORD|SECRET|TOKEN|API_KEY).*")) {
                assertThat((String) variable.getValue()).as(variable.getKey()).matches("|CHANGE_ME");
            }
        }
    }

    /** The template documents every environment variable the shipped configuration reads. */
    @Test
    void theEnvironmentTemplateListsEveryVariableTheServerReads() throws IOException {
        Pattern reference = Pattern.compile("\\$\\{([A-Z][A-Z0-9_]*)");
        Map<String, Object> template = envTemplate();
        for (String resource : List.of("application.yml", "application-prod.yml")) {
            Matcher matcher = reference.matcher(new ClassPathResource(resource).getContentAsString(StandardCharsets.UTF_8));
            while (matcher.find()) {
                assertThat(template).as(resource).containsKey(matcher.group(1));
            }
        }
    }

    /** Copying the template without filling it in must not give a running production server. */
    @Test
    void productionRefusesTheUnchangedTemplateAndAcceptsRealValues() throws IOException {
        Map<String, Object> template = envTemplate();
        assertThat(ProductionSecretsCheck.problems(productionEnvironment(template))).contains(
                "DATABASE_URL still contains the placeholder value.",
                "DATABASE_USERNAME still contains the placeholder value.",
                "DATABASE_PASSWORD is a default or placeholder value.",
                "APP_CHECKIN_TOKEN_SECRET is still the placeholder value; set a real one or leave it empty.");

        Map<String, Object> filledIn = new LinkedHashMap<>(template);
        filledIn.put("DATABASE_URL", "jdbc:postgresql://db.internal:5432/ekipa?sslmode=require");
        filledIn.put("DATABASE_USERNAME", "ekipa_app");
        filledIn.put("DATABASE_PASSWORD", "k3P9-vQ2x-Lm7w-Z8rT-4hNa");
        filledIn.put("APP_CHECKIN_TOKEN_SECRET", "0123456789abcdefghijklmnopqrstuvwxyzABCD");
        assertThat(ProductionSecretsCheck.problems(productionEnvironment(filledIn))).isEmpty();
    }

    /** The environment production would see: the variables first, then application-prod.yml, then application.yml. */
    private static MockEnvironment productionEnvironment(Map<String, Object> variables) throws IOException {
        MockEnvironment environment = new MockEnvironment();
        environment.getPropertySources().addFirst(new MapPropertySource("environment", variables));
        YamlPropertySourceLoader loader = new YamlPropertySourceLoader();
        for (String resource : List.of("application-prod.yml", "application.yml")) {
            for (PropertySource<?> source : loader.load(resource, new FileSystemResource("src/main/resources/" + resource))) {
                environment.getPropertySources().addLast(source);
            }
        }
        return environment;
    }
}
