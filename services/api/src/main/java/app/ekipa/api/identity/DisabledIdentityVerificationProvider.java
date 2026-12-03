package app.ekipa.api.identity;

import org.springframework.stereotype.Component;

/** The only provider today: identity verification is not available. No identity documents are stored. */
@Component
public class DisabledIdentityVerificationProvider implements IdentityVerificationProvider {
    @Override
    public boolean isAvailable() {
        return false;
    }
}
