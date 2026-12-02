package app.ekipa.api.auth;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "app.sms.provider", havingValue = "disabled", matchIfMissing = true)
public class DisabledSmsSender implements SmsSender {
    @Override
    public boolean isAvailable() {
        return false;
    }

    @Override
    public void sendCode(String phone, String code) {
        throw new IllegalStateException("SMS provider is not configured");
    }
}
