package app.ekipa.api.postgres;

import static org.assertj.core.api.Assertions.assertThat;

import app.ekipa.api.messaging.MessagingModels;
import app.ekipa.api.messaging.MessagingService;
import app.ekipa.api.support.TestApi;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

/** SP-12 constraints on real PostgreSQL: one conversation per friend pair and one stored message per client id, even in parallel. */
@PostgresTest
class MessagingPostgresTest {
    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private MessagingService messaging;

    @Test
    void parallelOpensAndSendsStayUnique() throws Exception {
        TestApi api = new TestApi(mockMvc, objectMapper, jdbc);
        TestApi.User a = api.verifiedUser("pga");
        TestApi.User b = api.verifiedUser("pgb");
        api.makeFriends(a, b);
        ExecutorService pool = Executors.newFixedThreadPool(8);
        CountDownLatch go = new CountDownLatch(1);
        List<Future<UUID>> opens = new ArrayList<>();
        for (int i = 0; i < 8; i++) {
            final boolean fromA = i % 2 == 0;
            opens.add(pool.submit(() -> {
                go.await();
                return messaging.open(fromA ? a.id() : b.id(),
                        new MessagingModels.OpenRequest("DIRECT", fromA ? b.id() : a.id(), null, null)).id();
            }));
        }
        go.countDown();
        UUID first = opens.get(0).get();
        for (Future<UUID> f : opens) {
            assertThat(f.get()).isEqualTo(first);
        }
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM conversations WHERE kind = 'DIRECT' AND (direct_low = ? OR direct_high = ?)",
                Integer.class, a.id(), a.id())).isEqualTo(1);

        CountDownLatch go2 = new CountDownLatch(1);
        List<Future<UUID>> sends = new ArrayList<>();
        for (int i = 0; i < 8; i++) {
            sends.add(pool.submit(() -> {
                go2.await();
                return messaging.send(a.id(), first, new MessagingModels.SendRequest("hi", "same-client-id")).id();
            }));
        }
        go2.countDown();
        int failures = 0;
        for (Future<UUID> f : sends) {
            try {
                f.get();
            } catch (Exception e) {
                failures++; // a losing racer may see the unique constraint; it must never create a second row
            }
        }
        pool.shutdown();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM messages WHERE conversation_id = ?", Integer.class, first)).isEqualTo(1);
        assertThat(failures).isLessThan(8);
    }
}
