package app.ekipa.api.messaging;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.function.Consumer;
import org.springframework.stereotype.Component;

/** In-process fan-out of new messages to live subscribers (the WebSocket). One API instance today (see architecture gate). */
@Component
public class MessageEvents {
    private final List<Consumer<MessagingModels.MessageResponse>> listeners = new CopyOnWriteArrayList<>();

    public void subscribe(Consumer<MessagingModels.MessageResponse> listener) {
        listeners.add(listener);
    }

    public void publish(MessagingModels.MessageResponse message) {
        for (Consumer<MessagingModels.MessageResponse> l : listeners) {
            try {
                l.accept(message);
            } catch (RuntimeException ignored) {
                // A broken subscriber must never fail the send.
            }
        }
    }
}
