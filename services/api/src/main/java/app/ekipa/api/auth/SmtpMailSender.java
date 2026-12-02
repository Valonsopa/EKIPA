package app.ekipa.api.auth;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "app.mail.provider", havingValue = "smtp")
public class SmtpMailSender implements MailSender {
    private final JavaMailSender mailSender;
    private final String from;

    public SmtpMailSender(
            JavaMailSender mailSender,
            @Value("${app.mail.from:no-reply@ekipa.local}") String from) {
        this.mailSender = mailSender;
        this.from = from;
    }

    @Override
    public boolean isAvailable() {
        return true;
    }

    @Override
    public void sendVerificationCode(String email, String code) {
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(email);
        message.setSubject("EKIPA verification code");
        message.setText("Your EKIPA verification code is: " + code);
        mailSender.send(message);
    }
}
