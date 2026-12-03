package app.ekipa.api.identity;

/**
 * An outside identity-verification vendor (ID document or face check). None is integrated: choosing one needs
 * the legal review (GDPR / North Macedonia law, DPIA, vendor DPA) described in docs/IMPLEMENTATION_STATUS.md.
 */
public interface IdentityVerificationProvider {
    boolean isAvailable();
}
