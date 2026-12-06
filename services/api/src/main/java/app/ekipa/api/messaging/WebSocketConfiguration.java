package app.ekipa.api.messaging;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;

@Configuration
@EnableWebSocket
public class WebSocketConfiguration implements WebSocketConfigurer {
    private final MessagingSocketHandler handler;
    private final String[] allowedOrigins;

    public WebSocketConfiguration(MessagingSocketHandler handler,
            @Value("${ekipa.ws.allowed-origins:}") String[] allowedOrigins) {
        this.handler = handler;
        this.allowedOrigins = allowedOrigins;
    }

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        // Native apps send no Origin; browsers are limited to the configured origins (none by default).
        registry.addHandler(handler, "/v1/ws").setAllowedOrigins(allowedOrigins);
    }
}
