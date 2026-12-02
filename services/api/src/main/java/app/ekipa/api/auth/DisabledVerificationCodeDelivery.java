package app.ekipa.api.auth;

import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import java.util.Optional;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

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
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, ErrorCode.EMAIL_NOT_CONFIGURED);
        }
        mailSender.sendVerificationCode(email, code);
    }

    @Override
    public Optional<String> debugCodeFor(UUID userId) {
        return Optional.empty();
    }
}
