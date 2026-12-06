package app.ekipa.api.notification;

import java.util.Map;

/** Outside service for push delivery (Expo, FCM or APNs). Selected by {@code ekipa.push.provider}; the default sends nothing. */
public interface PushSender {
    boolean isAvailable();

    /** Returns false when the provider rejected the token (it is then dropped). Never throws for a bad token. */
    boolean send(String deviceToken, String title, String body, Map<String, String> data);
}
