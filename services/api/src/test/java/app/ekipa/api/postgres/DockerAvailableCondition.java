package app.ekipa.api.postgres;

import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.extension.ConditionEvaluationResult;
import org.junit.jupiter.api.extension.ExecutionCondition;
import org.junit.jupiter.api.extension.ExtensionContext;
import org.testcontainers.DockerClientFactory;

/**
 * Runs the PostgreSQL tests only when Docker answers. Without Docker they are reported as skipped, with the
 * reason, and {@code scripts/test-all.mjs} prints how many ran. Set {@code EKIPA_REQUIRE_POSTGRES_TESTS=true}
 * (CI does) to make a missing Docker a test failure instead of a skip.
 */
public class DockerAvailableCondition implements ExecutionCondition {
    static final String REQUIRE_ENV = "EKIPA_REQUIRE_POSTGRES_TESTS";
    /** Docker Desktop can accept connections while its engine never answers; do not wait for ever. */
    private static final long CHECK_SECONDS = 30;
    private static volatile Boolean available;

    @Override
    public ConditionEvaluationResult evaluateExecutionCondition(ExtensionContext context) {
        if ("true".equalsIgnoreCase(System.getenv(REQUIRE_ENV))) {
            return ConditionEvaluationResult.enabled(REQUIRE_ENV + "=true: PostgreSQL tests are required");
        }
        if (dockerAvailable()) {
            return ConditionEvaluationResult.enabled("Docker is available");
        }
        return ConditionEvaluationResult.disabled(
                "Docker is not running: PostgreSQL (Testcontainers) tests skipped. Start Docker and run again.");
    }

    private static boolean dockerAvailable() {
        Boolean known = available;
        if (known == null) {
            ExecutorService executor = Executors.newSingleThreadExecutor(runnable -> {
                Thread thread = new Thread(runnable, "docker-availability-check");
                thread.setDaemon(true);
                return thread;
            });
            try {
                known = CompletableFuture
                        .supplyAsync(() -> DockerClientFactory.instance().isDockerAvailable(), executor)
                        .get(CHECK_SECONDS, TimeUnit.SECONDS);
            } catch (Exception | Error unavailable) {
                known = false;
            } finally {
                executor.shutdownNow();
            }
            available = known;
        }
        return known;
    }
}
