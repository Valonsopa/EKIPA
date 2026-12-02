package app.ekipa.api.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.mail.javamail.JavaMailSender;

/** The mail and SMS adapters are chosen by app.mail.provider and app.sms.provider. */
class MailAndSmsSenderSelectionTest {
    private final ApplicationContextRunner mail = new ApplicationContextRunner()
            .withBean(JavaMailSender.class, () -> mock(JavaMailSender.class))
            .withUserConfiguration(DisabledMailSender.class, LoggingMailSender.class, SmtpMailSender.class);

    private final ApplicationContextRunner sms = new ApplicationContextRunner()
            .withUserConfiguration(DisabledSmsSender.class, LoggingSmsSender.class);

    @Test
    void mailIsDisabledWhenNoProviderIsConfigured() {
        mail.run(context -> {
            assertThat(context).hasSingleBean(MailSender.class);
            assertThat(context.getBean(MailSender.class)).isInstanceOf(DisabledMailSender.class);
            assertThat(context.getBean(MailSender.class).isAvailable()).isFalse();
        });
    }

    @Test
    void mailProviderPropertySelectsTheAdapter() {
        mail.withPropertyValues("app.mail.provider=disabled").run(context ->
                assertThat(context.getBean(MailSender.class)).isInstanceOf(DisabledMailSender.class));
        mail.withPropertyValues("app.mail.provider=logging").run(context -> {
            assertThat(context).hasSingleBean(MailSender.class);
            assertThat(context.getBean(MailSender.class)).isInstanceOf(LoggingMailSender.class);
        });
        mail.withPropertyValues("app.mail.provider=smtp", "app.mail.from=team@ekipa.test").run(context -> {
            assertThat(context).hasSingleBean(MailSender.class);
            assertThat(context.getBean(MailSender.class)).isInstanceOf(SmtpMailSender.class);
            assertThat(context.getBean(MailSender.class).isAvailable()).isTrue();
        });
    }

    @Test
    void smsIsDisabledByDefaultAndLoggingOnlyWhenSwitchedOn() {
        sms.run(context -> {
            assertThat(context).hasSingleBean(SmsSender.class);
            assertThat(context.getBean(SmsSender.class)).isInstanceOf(DisabledSmsSender.class);
            assertThat(context.getBean(SmsSender.class).isAvailable()).isFalse();
        });
        sms.withPropertyValues("app.sms.provider=logging").run(context -> {
            assertThat(context).hasSingleBean(SmsSender.class);
            assertThat(context.getBean(SmsSender.class)).isInstanceOf(LoggingSmsSender.class);
        });
    }
}
