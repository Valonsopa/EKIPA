package app.ekipa.api.observability;

import app.ekipa.api.security.AdminAuthorizationService;
import app.ekipa.api.security.AuthPrincipal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.function.Supplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.authorization.AuthorizationManager;
import org.springframework.security.core.Authentication;
import org.springframework.security.web.access.intercept.RequestAuthorizationContext;
import org.springframework.stereotype.Component;

/**
 * Who may read the actuator endpoints other than health and info (metrics, Prometheus): a signed-in moderator or
 * super admin, or a scraper presenting the configured {@code APP_METRICS_TOKEN} as a bearer token. Without a token
 * configured (or with one shorter than 32 characters) only staff can read the metrics.
 */
@Component
public class MetricsAccess implements AuthorizationManager<RequestAuthorizationContext> {
    static final int MIN_TOKEN_LENGTH = 32;
    private static final Logger log = LoggerFactory.getLogger(MetricsAccess.class);

    private final AdminAuthorizationService authorization;
    private final byte[] scrapeHeader;

    public MetricsAccess(
            AdminAuthorizationService authorization,
            @Value("${app.monitoring.metrics-token:}") String metricsToken) {
        this.authorization = authorization;
        String token = metricsToken == null ? "" : metricsToken.trim();
        if (!token.isEmpty() && token.length() < MIN_TOKEN_LENGTH) {
            log.warn("APP_METRICS_TOKEN is shorter than {} characters and is ignored", MIN_TOKEN_LENGTH);
            token = "";
        }
        this.scrapeHeader = token.isEmpty() ? null : ("Bearer " + token).getBytes(StandardCharsets.UTF_8);
    }

    @Override
    public AuthorizationDecision check(Supplier<Authentication> authentication, RequestAuthorizationContext context) {
        if (scrapeHeader != null) {
            String header = context.getRequest().getHeader("Authorization");
            if (header != null && MessageDigest.isEqual(scrapeHeader, header.getBytes(StandardCharsets.UTF_8))) {
                return new AuthorizationDecision(true);
            }
        }
        Authentication current = authentication.get();
        boolean staff = current != null
                && current.getPrincipal() instanceof AuthPrincipal principal
                && authorization.isStaff(principal.userId());
        return new AuthorizationDecision(staff);
    }
}
