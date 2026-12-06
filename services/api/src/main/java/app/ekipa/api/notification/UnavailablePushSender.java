package app.ekipa.api.notification;

import java.util.Map;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/** The configured-off implementation: in-app notifications still work, no push leaves the server. */
@Component
@ConditionalOnProperty(name = "ekipa.push.provider", havingValue = "disabled", matchIfMissing = true)
public class UnavailablePushSender implements PushSender {
    @Override
    public boolean isAvailable() {
        return false;
    }

    @Override
    public boolean send(String deviceToken, String title, String body, Map<String, String> data) {
        return false;
    }
}
