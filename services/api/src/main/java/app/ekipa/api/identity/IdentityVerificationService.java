package app.ekipa.api.identity;

import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * Identity verification stays switched off until the legal review is done (AC-23). It is available only when
 * the feature flag {@code app.identity-verification.enabled} (APP_IDENTITY_VERIFICATION_ENABLED, default false)
 * is on AND an approved provider is integrated. Neither is true today, so every request answers 503
 * IDENTITY_VERIFICATION_UNAVAILABLE.
 */
@Service
public class IdentityVerificationService {
    private final boolean enabled;
    private final IdentityVerificationProvider provider;

    public IdentityVerificationService(
            @Value("${app.identity-verification.enabled:false}") boolean enabled,
            IdentityVerificationProvider provider) {
        this.enabled = enabled;
        this.provider = provider;
    }

    public boolean isEnabled() {
        return enabled;
    }

    public boolean isAvailable() {
        return enabled && provider.isAvailable();
    }

    public void requireAvailable() {
        if (!isAvailable()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, ErrorCode.IDENTITY_VERIFICATION_UNAVAILABLE);
        }
    }
}
