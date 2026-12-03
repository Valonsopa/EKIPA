package app.ekipa.api.observability;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.UUID;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Gives every HTTP request a request id and writes one access-log line when it ends (T07).
 *
 * <p>The id comes from a well-formed {@code X-Request-Id} header (so a proxy's id is kept) or is a new UUID. It is put
 * in the logging context as {@code requestId}, so every log line written while the request runs carries it, and it
 * is sent back in the {@code X-Request-Id} response header. The access-log line holds the method, the path without
 * its query string, the status and the duration: never headers, bodies or query parameters, which can hold
 * passwords, tokens and codes. The filter runs before Spring Security, so refused requests are logged too.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class RequestIdFilter extends OncePerRequestFilter {
    public static final String HEADER = "X-Request-Id";
    public static final String MDC_KEY = "requestId";
    /** Letters, digits, dot, underscore and dash, at most 64 characters: anything else is replaced by a new id. */
    private static final Pattern ACCEPTED_ID = Pattern.compile("[A-Za-z0-9._-]{1,64}");
    private static final Logger log = LoggerFactory.getLogger("app.ekipa.api.access");

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {
        String incoming = request.getHeader(HEADER);
        String requestId = incoming != null && ACCEPTED_ID.matcher(incoming).matches()
                ? incoming
                : UUID.randomUUID().toString();
        long started = System.nanoTime();
        MDC.put(MDC_KEY, requestId);
        response.setHeader(HEADER, requestId);
        boolean failed = false;
        try {
            filterChain.doFilter(request, response);
        } catch (IOException | ServletException | RuntimeException failure) {
            // Not handled by the application: logged here, while the request id is still in the logging context. The
            // container answers 500, but the response does not carry that status yet.
            failed = true;
            log.atError().setMessage("request failed").setCause(failure).log();
            throw failure;
        } finally {
            long durationMs = (System.nanoTime() - started) / 1_000_000;
            String path = request.getRequestURI().substring(request.getContextPath().length());
            int status = failed && response.getStatus() < 400 ? 500 : response.getStatus();
            log.atInfo()
                    .setMessage("request completed")
                    .addKeyValue("method", request.getMethod())
                    .addKeyValue("path", path)
                    .addKeyValue("status", status)
                    .addKeyValue("durationMs", durationMs)
                    .log();
            MDC.remove(MDC_KEY);
        }
    }
}
