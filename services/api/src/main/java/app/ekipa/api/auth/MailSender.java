package app.ekipa.api.auth;

public interface MailSender {
    boolean isAvailable();

    void sendVerificationCode(String email, String code);
}
