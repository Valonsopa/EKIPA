package app.ekipa.api.auth;

import java.util.Optional;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

@Component
@Profile("prod")
public class DisabledVerificationCodeDelivery implements VerificationCodeDelivery {
    private final MailSender mailSender;

    public DisabledVerificationCodeDelivery(MailSender mailSender) {
        this.mailSender = mailSender;
    }

    @Override
    public boolean isAvailable() {
        return mailSender.isAvailable();
    }

    @Override
    public void send(UUID userId, String email, String code) {
        if (!mailSender.isAvailable()) {
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE, "Email verification provider is not configured");
        }
        mailSender.sendVerificationCode(email, code);
    }

    @Override
    public Optional<String> debugCodeFor(UUID userId) {
        return Optional.empty();
    }
}
