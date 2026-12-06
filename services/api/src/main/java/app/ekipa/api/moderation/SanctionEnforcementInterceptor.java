package app.ekipa.api.moderation;

import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import app.ekipa.api.security.AuthPrincipal;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.List;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.util.AntPathMatcher;
import org.springframework.web.util.UrlPathHelper;
import org.springframework.web.servlet.HandlerInterceptor;

/**
 * Applies moderation sanctions to every changing request (AC-19). Reading stays possible for everyone.
 *
 * <ul>
 *   <li>SUSPEND: no POST, PUT, PATCH or DELETE, except the safety and privacy paths below, so a suspended person can
 *       still appeal, block or report someone, manage their sessions and delete their account.</li>
 *   <li>MUTE: no publishing of things other people see (posts, matches, squads, teams, tournaments, invitations,
 *       friend requests, profile text).</li>
 * </ul>
 */
@Component
public class SanctionEnforcementInterceptor implements HandlerInterceptor {
    private static final Set<String> READ_METHODS = Set.of("GET", "HEAD", "OPTIONS");
    private static final AntPathMatcher PATHS = new AntPathMatcher();

    /** Paths a suspended account may still change. */
    private static final List<String> ALLOWED_WHILE_SUSPENDED = List.of(
            "/v1/auth/**",
            "/v1/me/moderation/**",
            "/v1/me/account-deletion",
            "/v1/me/sessions/**",
            "/v1/blocks",
            "/v1/blocks/**",
            "/v1/reports");

    /** Method and path of each publishing request a muted account may not make. */
    private static final List<String[]> BLOCKED_WHILE_MUTED = List.of(
            new String[] {"POST", "/v1/availability"},
            new String[] {"PATCH", "/v1/availability/*"},
            new String[] {"POST", "/v1/availability/*/invite"},
            new String[] {"POST", "/v1/matches"},
            new String[] {"POST", "/v1/matches/*/invitations"},
            new String[] {"POST", "/v1/matches/*/result"},
            new String[] {"POST", "/v1/casual-squads"},
            new String[] {"POST", "/v1/teams"},
            new String[] {"POST", "/v1/teams/*/invitations"},
            new String[] {"POST", "/v1/teams/*/availability"},
            new String[] {"PATCH", "/v1/teams/availability/*"},
            new String[] {"POST", "/v1/team-matches"},
            new String[] {"POST", "/v1/tournaments"},
            new String[] {"PATCH", "/v1/me/profile"},
            new String[] {"POST", "/v1/friends/requests"},
            new String[] {"POST", "/v1/stories"});

    private final SanctionService sanctionService;

    public SanctionEnforcementInterceptor(SanctionService sanctionService) {
        this.sanctionService = sanctionService;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        String method = request.getMethod();
        if (READ_METHODS.contains(method)) {
            return true;
        }
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !(authentication.getPrincipal() instanceof AuthPrincipal principal)) {
            return true;
        }
        // The path Spring MVC routes on: percent-decoded and without ";" parameters. The raw request URI would let
        // "/v1/%61vailability" skip the rules below while still reaching the "/v1/availability" handler.
        String path = UrlPathHelper.defaultInstance.getPathWithinApplication(request);
        if (ALLOWED_WHILE_SUSPENDED.stream().anyMatch(pattern -> PATHS.match(pattern, path))) {
            return true;
        }
        SanctionService.Restrictions restrictions = sanctionService.current(principal.userId());
        if (restrictions.suspended()) {
            throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.ACCOUNT_SUSPENDED);
        }
        if (restrictions.muted() && BLOCKED_WHILE_MUTED.stream()
                .anyMatch(rule -> rule[0].equals(method) && PATHS.match(rule[1], path))) {
            throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.ACCOUNT_MUTED);
        }
        return true;
    }
}
