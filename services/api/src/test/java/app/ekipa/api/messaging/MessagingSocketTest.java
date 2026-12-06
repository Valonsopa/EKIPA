package app.ekipa.api.messaging;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import app.ekipa.api.support.TestApi;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.util.UUID;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.handler.TextWebSocketHandler;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureMockMvc
@ActiveProfiles("test")
class MessagingSocketTest {
    @LocalServerPort private int port;
    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbc;

    private static class Client extends TextWebSocketHandler {
        final BlockingQueue<String> frames = new LinkedBlockingQueue<>();
        volatile CloseStatus closed;

        @Override
        protected void handleTextMessage(WebSocketSession session, TextMessage message) {
            frames.add(message.getPayload());
        }

        @Override
        public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
            closed = status;
        }
    }

    private WebSocketSession connect(Client client) throws Exception {
        return new StandardWebSocketClient().execute(client, "ws://localhost:" + port + "/v1/ws").get(10, TimeUnit.SECONDS);
    }

    @Test
    void deliversToAuthorisedSubscribersAndStopsWhenAccessEnds() throws Exception {
        TestApi api = new TestApi(mockMvc, objectMapper, jdbc);
        TestApi.User a = api.verifiedUser("wa");
        TestApi.User b = api.verifiedUser("wb");
        TestApi.User c = api.verifiedUser("wc");
        api.makeFriends(a, b);
        var r = mockMvc.perform(post("/v1/conversations").header("Authorization", a.bearer()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"kind\":\"DIRECT\",\"userId\":\"" + b.id() + "\"}")).andReturn();
        UUID conv = UUID.fromString(objectMapper.readTree(r.getResponse().getContentAsString()).get("id").asText());

        // Anything before auth closes the socket.
        Client rude = new Client();
        WebSocketSession early = connect(rude);
        early.sendMessage(new TextMessage("{\"type\":\"subscribe\",\"conversationId\":\"" + conv + "\"}"));
        long end = System.currentTimeMillis() + 5000;
        while (rude.closed == null && System.currentTimeMillis() < end) {
            Thread.sleep(50);
        }
        assertThat(rude.closed).isNotNull();

        Client bob = new Client();
        WebSocketSession bs = connect(bob);
        bs.sendMessage(new TextMessage("{\"type\":\"auth\",\"token\":\"" + b.tokens().accessToken() + "\"}"));
        assertThat(bob.frames.poll(5, TimeUnit.SECONDS)).contains("ready");
        bs.sendMessage(new TextMessage("{\"type\":\"subscribe\",\"conversationId\":\"" + conv + "\"}"));
        assertThat(bob.frames.poll(5, TimeUnit.SECONDS)).contains("subscribed");

        // A stranger cannot subscribe.
        Client eve = new Client();
        WebSocketSession es = connect(eve);
        es.sendMessage(new TextMessage("{\"type\":\"auth\",\"token\":\"" + c.tokens().accessToken() + "\"}"));
        assertThat(eve.frames.poll(5, TimeUnit.SECONDS)).contains("ready");
        es.sendMessage(new TextMessage("{\"type\":\"subscribe\",\"conversationId\":\"" + conv + "\"}"));
        assertThat(eve.frames.poll(5, TimeUnit.SECONDS)).contains("NOT_FOUND");

        mockMvc.perform(post("/v1/conversations/{id}/messages", conv).header("Authorization", a.bearer())
                .contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"live!\",\"clientId\":\"w1\"}"));
        assertThat(bob.frames.poll(5, TimeUnit.SECONDS)).contains("\"type\":\"message\"").contains("live!");
        assertThat(eve.frames.poll(500, TimeUnit.MILLISECONDS)).isNull();

        // After unfriending, the subscription is still open but delivery stops (re-authorised on every delivery).
        mockMvc.perform(delete("/v1/friends/{id}", a.id()).header("Authorization", b.bearer()));
        mockMvc.perform(post("/v1/conversations/{id}/messages", conv).header("Authorization", a.bearer())
                .contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"nope\",\"clientId\":\"w2\"}"));
        assertThat(bob.frames.poll(700, TimeUnit.MILLISECONDS)).isNull();
        bs.close();
        es.close();
    }
}
