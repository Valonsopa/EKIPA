package app.ekipa.api.postgres;

import static org.assertj.core.api.Assertions.assertThat;

import app.ekipa.api.support.TestApi;
import app.ekipa.api.xp.XpService;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

/** SP-10 on real PostgreSQL: twelve parallel awards for the same event key write exactly one row. */
@PostgresTest
class XpConcurrencyPostgresTest {
    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private XpService xp;

    @Test
    void parallelAwardsOfOneKeyProduceOneRow() throws Exception {
        TestApi.User user = new TestApi(mockMvc, objectMapper, jdbc).verifiedUser("xpc");
        int threads = 12;
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        List<Future<Boolean>> results = new ArrayList<>();
        for (int i = 0; i < threads; i++) {
            Callable<Boolean> task = () -> {
                start.await();
                return xp.award(user.id(), "ATTEND:race", "VERIFIED_MATCH", 20, UUID.randomUUID(), null, Instant.now());
            };
            results.add(pool.submit(task));
        }
        start.countDown();
        int written = 0;
        for (Future<Boolean> f : results) {
            if (f.get()) {
                written++;
            }
        }
        pool.shutdown();
        assertThat(written).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM player_xp_events WHERE user_id = ?", Integer.class, user.id())).isEqualTo(1);
    }
}
