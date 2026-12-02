package app.ekipa.api.auth;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "app.mail.provider", havingValue = "logging")
public class LoggingMailSender implements MailSender {
    private static final Logger LOG = LoggerFactory.getLogger(LoggingMailSender.class);

    @Override
    public boolean isAvailable() {
        return true;
    }

    @Override
    public void sendVerificationCode(String email, String code) {
        LOG.info("Development verification code for {}: {}", email, code);
    }
}
