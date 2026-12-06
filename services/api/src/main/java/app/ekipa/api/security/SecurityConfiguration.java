package app.ekipa.api.security;

import app.ekipa.api.observability.MetricsAccess;
import jakarta.servlet.DispatcherType;
import java.time.Clock;
import java.time.Duration;
import java.util.Arrays;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.actuate.autoconfigure.security.servlet.EndpointRequest;
import org.springframework.boot.actuate.health.HealthEndpoint;
import org.springframework.boot.actuate.info.InfoEndpoint;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.header.writers.CrossOriginResourcePolicyHeaderWriter.CrossOriginResourcePolicy;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter.ReferrerPolicy;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

@Configuration
public class SecurityConfiguration {
    /** The API only ever answers with JSON (or a redirect), so a page served from it may load and frame nothing. */
    static final String CONTENT_SECURITY_POLICY = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; "
            + "form-action 'none'";
    static final Duration HSTS_MAX_AGE = Duration.ofDays(365);
    private static final java.util.regex.Pattern ORIGIN = java.util.regex.Pattern.compile(
            "^(https://[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?(:[0-9]{1,5})?|http://localhost(:[0-9]{1,5})?)$");

    @Bean
    SecurityFilterChain securityFilterChain(
            HttpSecurity http,
            BearerTokenFilter bearerTokenFilter,
            MetricsAccess metricsAccess,
            CorsConfigurationSource corsConfigurationSource) throws Exception {
        return http
                // Bearer tokens only, no cookies: CSRF protection is not needed.
                .csrf(csrf -> csrf.disable())
                .cors(cors -> cors.configurationSource(corsConfigurationSource))
                // Spring Security already sends nosniff, no-store caching and X-Frame-Options; T08 adds a strict
                // CSP, no referrer, a one-year HSTS (https requests only) and no cross-origin embedding.
                .headers(headers -> headers
                        .contentSecurityPolicy(csp -> csp.policyDirectives(CONTENT_SECURITY_POLICY))
                        .referrerPolicy(referrer -> referrer.policy(ReferrerPolicy.NO_REFERRER))
                        .frameOptions(frame -> frame.deny())
                        .httpStrictTransportSecurity(hsts -> hsts
                                .includeSubDomains(true)
                                .maxAgeInSeconds(HSTS_MAX_AGE.toSeconds()))
                        .crossOriginResourcePolicy(corp -> corp.policy(CrossOriginResourcePolicy.SAME_ORIGIN)))
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(authorize -> authorize
                        // A controller that answers with an error status (ResponseStatusException) makes Tomcat render
                        // it through an ERROR dispatch to /error. That dispatch belongs to a request that was already
                        // authorised, so it must not be checked again: otherwise every such error on a public route
                        // (for example 403 "verify your email first" on sign-in) reached the client as 401 (T08,
                        // found by PilotAcceptanceTest over real HTTP). A direct request to /error is still a normal
                        // dispatch and needs a session.
                        .dispatcherTypeMatchers(DispatcherType.ERROR).permitAll()
                        // Monitoring (T07): health and info are public (health shows only UP or DOWN); metrics and
                        // Prometheus need a staff account or the scraper token (see MetricsAccess).
                        .requestMatchers(EndpointRequest.to(HealthEndpoint.class, InfoEndpoint.class)).permitAll()
                        .requestMatchers(EndpointRequest.toAnyEndpoint()).access(metricsAccess)
                        .requestMatchers(HttpMethod.GET, "/v1/activities/**", "/v1/countries/**", "/v1/cities/**").permitAll()
                        // The WebSocket handshake carries no token; the first message authenticates (see MessagingSocketHandler).
                        .requestMatchers("/v1/ws").permitAll()
                        // Steam sends the browser back here; the single-use state identifies the user.
                        .requestMatchers(HttpMethod.GET, "/v1/steam/openid/return").permitAll()
                        .requestMatchers(HttpMethod.POST,
                                "/v1/auth/register",
                                "/v1/auth/verify-email",
                                "/v1/auth/resend-verification",
                                "/v1/auth/forgot-password",
                                "/v1/auth/reset-password",
                                "/v1/auth/phone/start",
                                "/v1/auth/phone/verify",
                                "/v1/auth/login",
                                "/v1/auth/refresh").permitAll()
                        .anyRequest().authenticated())
                .exceptionHandling(exceptions -> exceptions
                        .authenticationEntryPoint((request, response, cause) -> {
                            response.setStatus(HttpStatus.UNAUTHORIZED.value());
                            response.setContentType("application/problem+json");
                            response.getWriter().write(
                                    "{\"type\":\"about:blank\",\"title\":\"Unauthorized\",\"status\":401,"
                                            + "\"detail\":\"Authentication required\",\"code\":\"UNAUTHENTICATED\"}");
                        })
                        .accessDeniedHandler((request, response, cause) -> {
                            response.setStatus(HttpStatus.FORBIDDEN.value());
                            response.setContentType("application/problem+json");
                            response.getWriter().write(
                                    "{\"type\":\"about:blank\",\"title\":\"Forbidden\",\"status\":403,"
                                            + "\"code\":\"FORBIDDEN\"}");
                        }))
                .addFilterBefore(bearerTokenFilter, UsernamePasswordAuthenticationFilter.class)
                .build();
    }

    /**
     * Cross-origin rules: only the origins in {@code APP_CORS_ALLOWED_ORIGINS} may call the API from a browser,
     * with bearer tokens and without cookies. With none configured (the default) every cross-origin browser request
     * is refused with 403. Native apps and server-to-server calls send no Origin header and are not affected.
     */
    @Bean
    CorsConfigurationSource corsConfigurationSource(@Value("${app.cors.allowed-origins:}") String allowedOrigins) {
        List<String> origins = Arrays.stream(allowedOrigins.split(","))
                .map(String::trim)
                .filter(origin -> !origin.isEmpty())
                .toList();
        for (String origin : origins) {
            // Exact origins only: scheme, host and optional port. "http://localhost.attacker.example" and
            // "https://host/path" are not origins.
            if (!ORIGIN.matcher(origin).matches()) {
                throw new IllegalStateException(
                        "APP_CORS_ALLOWED_ORIGINS must list exact https:// origins (no wildcard): " + origin);
            }
        }
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOrigins(origins);
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(List.of("Authorization", "Content-Type", "Accept", "Accept-Language",
                "X-Request-Id"));
        configuration.setExposedHeaders(List.of("X-Request-Id", "Retry-After"));
        configuration.setAllowCredentials(false);
        configuration.setMaxAge(Duration.ofHours(1));
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(12);
    }

    @Bean
    Clock clock() {
        return Clock.systemUTC();
    }
}
