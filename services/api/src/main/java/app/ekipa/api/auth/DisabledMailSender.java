package app.ekipa.api.auth;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "app.mail.provider", havingValue = "disabled", matchIfMissing = true)
public class DisabledMailSender implements MailSender {
    @Override
    public boolean isAvailable() {
        return false;
    }

    @Override
    public void sendVerificationCode(String email, String code) {
        throw new IllegalStateException("Email provider is not configured");
    }
}
