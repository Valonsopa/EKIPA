package app.ekipa.api.auth;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "app.sms.provider", havingValue = "logging")
public class LoggingSmsSender implements SmsSender {
    private static final Logger LOG = LoggerFactory.getLogger(LoggingSmsSender.class);

    @Override
    public boolean isAvailable() {
        return true;
    }

    @Override
    public void sendCode(String phone, String code) {
        LOG.info("Development SMS code for {}: {}", phone, code);
    }
}
