package app.ekipa.api.messaging;

import app.ekipa.api.auth.AuthService;
import app.ekipa.api.security.AuthPrincipal;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import jakarta.annotation.PostConstruct;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;

/**
 * Live delivery for conversations (T18). Protocol, all JSON text frames:
 * client {@code {"type":"auth","token":"<access token>"}} then {@code {"type":"subscribe","conversationId":"..."}};
 * server {@code {"type":"ready"}}, {@code {"type":"subscribed",...}}, {@code {"type":"message","message":{...}}}.
 * Every subscribe and every delivery re-checks {@link MessagingService#canAccess}, so a block, unfriend, leaving a match
 * or a team ends delivery at once, and a revoked session cannot subscribe. REST remains the source of truth for history.
 */
@Component
public class MessagingSocketHandler extends TextWebSocketHandler {
    private final AuthService auth;
    private final MessagingService messaging;
    private final MessageEvents events;
    private final ObjectMapper mapper;
    private final Map<String, UUID> users = new ConcurrentHashMap<>();
    private final Map<String, Set<UUID>> subscriptions = new ConcurrentHashMap<>();
    private final Map<String, WebSocketSession> sessions = new ConcurrentHashMap<>();

    public MessagingSocketHandler(AuthService auth, MessagingService messaging, MessageEvents events, ObjectMapper mapper) {
        this.auth = auth;
        this.messaging = messaging;
        this.events = events;
        this.mapper = mapper;
    }

    @PostConstruct
    void listen() {
        events.subscribe(message -> {
            for (Map.Entry<String, WebSocketSession> e : sessions.entrySet()) {
                UUID user = users.get(e.getKey());
                Set<UUID> subs = subscriptions.get(e.getKey());
                if (user != null && subs != null && subs.contains(message.conversationId())
                        && messaging.canAccess(user, message.conversationId())) {
                    sendJson(e.getValue(), Map.of("type", "message", "message", message));
                }
            }
        });
    }

    @Override
    public void afterConnectionEstablished(WebSocketSession session) {
        sessions.put(session.getId(), session);
        subscriptions.put(session.getId(), ConcurrentHashMap.newKeySet());
    }

    @Override
    protected void handleTextMessage(WebSocketSession session, TextMessage text) throws IOException {
        JsonNode node;
        try {
            node = mapper.readTree(text.getPayload());
        } catch (IOException e) {
            session.close(CloseStatus.BAD_DATA);
            return;
        }
        String type = node.path("type").asText("");
        UUID user = users.get(session.getId());
        if ("auth".equals(type)) {
            var principal = auth.authenticateAccessToken(node.path("token").asText(""));
            if (principal.isEmpty()) {
                session.close(CloseStatus.POLICY_VIOLATION);
                return;
            }
            AuthPrincipal p = principal.get();
            users.put(session.getId(), p.userId());
            sendJson(session, Map.of("type", "ready"));
            return;
        }
        if (user == null) {
            session.close(CloseStatus.POLICY_VIOLATION); // nothing but auth is accepted before authenticating
            return;
        }
        if ("subscribe".equals(type)) {
            UUID conversation;
            try {
                conversation = UUID.fromString(node.path("conversationId").asText(""));
            } catch (IllegalArgumentException e) {
                sendJson(session, Map.of("type", "error", "code", "INVALID"));
                return;
            }
            if (messaging.canAccess(user, conversation)) {
                subscriptions.get(session.getId()).add(conversation);
                sendJson(session, Map.of("type", "subscribed", "conversationId", conversation.toString()));
            } else {
                sendJson(session, Map.of("type", "error", "code", "NOT_FOUND"));
            }
        } else if ("unsubscribe".equals(type)) {
            try {
                subscriptions.get(session.getId()).remove(UUID.fromString(node.path("conversationId").asText("")));
            } catch (IllegalArgumentException ignored) {
                // nothing to remove
            }
        } else if ("ping".equals(type)) {
            sendJson(session, Map.of("type", "pong"));
        }
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        sessions.remove(session.getId());
        users.remove(session.getId());
        subscriptions.remove(session.getId());
    }

    private void sendJson(WebSocketSession session, Object payload) {
        try {
            synchronized (session) {
                if (session.isOpen()) {
                    session.sendMessage(new TextMessage(mapper.writeValueAsString(payload)));
                }
            }
        } catch (IOException ignored) {
            // The client will reconnect and fetch history over REST.
        }
    }
}
