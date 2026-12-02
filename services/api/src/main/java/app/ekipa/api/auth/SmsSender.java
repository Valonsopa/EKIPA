package app.ekipa.api.auth;

public interface SmsSender {
    boolean isAvailable();

    void sendCode(String phone, String code);
}
