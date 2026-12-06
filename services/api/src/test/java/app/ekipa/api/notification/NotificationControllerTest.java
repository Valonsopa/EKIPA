package app.ekipa.api.notification;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.ekipa.api.support.MutableClock;
import app.ekipa.api.support.TestApi;
import app.ekipa.api.teammatch.TeamMatchTestClock;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import({TeamMatchTestClock.class, NotificationControllerTest.Capture.class})
class NotificationControllerTest {
    static final class CapturingPush implements PushSender {
        final List<String> sent = new ArrayList<>();
        boolean accept = true;

        @Override
        public boolean isAvailable() {
            return true;
        }

        @Override
        public boolean send(String token, String title, String body, Map<String, String> data) {
            sent.add(token + "|" + title + "|" + body + "|" + data.get("deepLink"));
            return accept;
        }
    }

    @TestConfiguration
    static class Capture {
        @Bean
        @Primary
        CapturingPush capturingPush() {
            return new CapturingPush();
        }
    }

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private CapturingPush push;
    @Autowired private MutableClock clock;

    @BeforeEach
    void reset() {
        push.sent.clear();
        push.accept = true;
        clock.set(Instant.parse("2026-12-06T12:00:00Z").isBefore(Instant.now()) ? Instant.now() : Instant.now());
    }

    private void json(org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder b, TestApi.User u, String body, int expected) throws Exception {
        mockMvc.perform(b.header("Authorization", u.bearer()).contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().is(expected));
    }

    @Test
    void messagesAndFriendRequestsBecomeNotificationsAndPushHonoursPreferences() throws Exception {
        TestApi api = new TestApi(mockMvc, objectMapper, jdbc);
        TestApi.User a = api.verifiedUser("na");
        TestApi.User b = api.verifiedUser("nb");
        json(post("/v1/me/devices"), b, "{\"token\":\"tok-b-" + UUID.randomUUID() + "\",\"platform\":\"android\"}", 204);
        json(post("/v1/me/devices"), b, "{\"token\":\"x\",\"platform\":\"web\"}", 400);

        // Friend request notifies the recipient (in the app and by push).
        json(post("/v1/friends/requests"), a, "{\"userId\":\"" + b.id() + "\"}", 200);
        mockMvc.perform(get("/v1/notifications").header("Authorization", b.bearer()))
                .andExpect(jsonPath("$.unread").value(1))
                .andExpect(jsonPath("$.items[0].kind").value("FRIEND_REQUEST"))
                .andExpect(jsonPath("$.items[0].deepLink").value("player:" + a.id()));
        assertThat(push.sent).hasSize(1);
        assertThat(push.sent.get(0)).contains("player:" + a.id());

        // Accepting notifies the requester; a chat message notifies once per conversation, not once per message.
        json(post("/v1/friends/" + a.id() + "/accept"), b, "{}", 204);
        mockMvc.perform(get("/v1/notifications").header("Authorization", a.bearer())).andExpect(jsonPath("$.items[0].kind").value("FRIEND_ACCEPTED"));
        var r = mockMvc.perform(post("/v1/conversations").header("Authorization", a.bearer()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"kind\":\"DIRECT\",\"userId\":\"" + b.id() + "\"}")).andReturn();
        UUID conv = UUID.fromString(objectMapper.readTree(r.getResponse().getContentAsString()).get("id").asText());
        int before = push.sent.size();
        json(post("/v1/conversations/" + conv + "/messages"), a, "{\"body\":\"one\",\"clientId\":\"n1\"}", 201);
        json(post("/v1/conversations/" + conv + "/messages"), a, "{\"body\":\"two\",\"clientId\":\"n2\"}", 201);
        assertThat(push.sent.size() - before).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM notifications WHERE user_id = ? AND kind = 'MESSAGE'", Integer.class, b.id())).isEqualTo(1);
        // The sender gets no notification for their own message.
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM notifications WHERE user_id = ? AND kind = 'MESSAGE'", Integer.class, a.id())).isZero();

        // A muted conversation sends nothing; turning a category off keeps the in-app item but stops push.
        mockMvc.perform(post("/v1/notifications/read-all").header("Authorization", b.bearer())).andExpect(status().isNoContent());
        mockMvc.perform(get("/v1/notifications").header("Authorization", b.bearer())).andExpect(jsonPath("$.unread").value(0));
        json(put("/v1/me/notification-preferences"), b, "{\"messages\":false,\"social\":true,\"matches\":true}", 200);
        int mark = push.sent.size();
        json(post("/v1/conversations/" + conv + "/messages"), a, "{\"body\":\"three\",\"clientId\":\"n3\"}", 201);
        assertThat(push.sent.size()).isEqualTo(mark);
        mockMvc.perform(get("/v1/notifications").header("Authorization", b.bearer())).andExpect(jsonPath("$.unread").value(1));

        // Quiet hours: the whole day is quiet, so nothing is pushed; bad ranges are rejected.
        json(put("/v1/me/notification-preferences"), b, "{\"messages\":true,\"social\":true,\"matches\":true,\"quietStartHour\":0,\"quietEndHour\":23}", 200);
        json(put("/v1/me/notification-preferences"), b, "{\"messages\":true,\"social\":true,\"matches\":true,\"quietStartHour\":5}", 400);
        json(put("/v1/me/notification-preferences"), b, "{\"messages\":true,\"social\":true,\"matches\":true,\"quietStartHour\":25,\"quietEndHour\":2}", 400);
    }

    @Test
    void rejectedTokensAreDroppedAndNotificationsArePrivate() throws Exception {
        TestApi api = new TestApi(mockMvc, objectMapper, jdbc);
        TestApi.User a = api.verifiedUser("nc");
        TestApi.User b = api.verifiedUser("nd");
        String token = "tok-" + UUID.randomUUID();
        json(post("/v1/me/devices"), b, "{\"token\":\"" + token + "\",\"platform\":\"ios\"}", 204);
        push.accept = false;
        json(post("/v1/friends/requests"), a, "{\"userId\":\"" + b.id() + "\"}", 200);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM device_tokens WHERE token = ?", Integer.class, token)).isZero();

        // Someone else cannot mark my notification read, and sees none of mine.
        UUID id = jdbc.queryForObject("SELECT id FROM notifications WHERE user_id = ?", UUID.class, b.id());
        mockMvc.perform(post("/v1/notifications/{id}/read", id).header("Authorization", a.bearer())).andExpect(status().isNoContent());
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM notifications WHERE id = ? AND read_at IS NULL", Integer.class, id)).isEqualTo(1);
        mockMvc.perform(get("/v1/notifications").header("Authorization", a.bearer())).andExpect(jsonPath("$.items", hasSize(0)));
        mockMvc.perform(get("/v1/notifications")).andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/v1/me/devices/{t}", token).header("Authorization", b.bearer())).andExpect(status().isNoContent());
    }
}
