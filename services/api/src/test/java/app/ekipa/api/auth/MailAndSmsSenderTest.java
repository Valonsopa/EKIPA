package app.ekipa.api.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;

class MailAndSmsSenderTest {
    @Test
    void mailAdaptersReportAvailabilityAndSendThroughTheConfiguredSender() {
        DisabledMailSender disabled = new DisabledMailSender();
        assertThat(disabled.isAvailable()).isFalse();
        assertThat(org.assertj.core.api.Assertions.catchThrowable(
                () -> disabled.sendVerificationCode("player@example.test", "123456")))
                .isInstanceOf(IllegalStateException.class);

        LoggingMailSender logging = new LoggingMailSender();
        assertThat(logging.isAvailable()).isTrue();
        logging.sendVerificationCode("player@example.test", "123456");

        JavaMailSender mailSender = mock(JavaMailSender.class);
        SmtpMailSender smtp = new SmtpMailSender(mailSender, "no-reply@ekipa.test");
        smtp.sendVerificationCode("player@example.test", "123456");
        ArgumentCaptor<SimpleMailMessage> sent = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mailSender).send(sent.capture());
        assertThat(sent.getValue().getTo()).containsExactly("player@example.test");
        assertThat(sent.getValue().getFrom()).isEqualTo("no-reply@ekipa.test");
        assertThat(sent.getValue().getText()).contains("123456");
    }

    @Test
    void smsDisabledAndLoggingAdaptersHaveExplicitAvailability() {
        DisabledSmsSender disabled = new DisabledSmsSender();
        assertThat(disabled.isAvailable()).isFalse();
        assertThat(org.assertj.core.api.Assertions.catchThrowable(
                () -> disabled.sendCode("+38970123456", "123456")))
                .isInstanceOf(IllegalStateException.class);

        LoggingSmsSender logging = new LoggingSmsSender();
        assertThat(logging.isAvailable()).isTrue();
        logging.sendCode("+38970123456", "123456");
    }
}
