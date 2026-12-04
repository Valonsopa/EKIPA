package app.ekipa.api.error;

import java.util.Map;
import org.springframework.boot.web.error.ErrorAttributeOptions;
import org.springframework.boot.web.servlet.error.DefaultErrorAttributes;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.WebRequest;

/**
 * Errors that never reach {@link ApiExceptionHandler} (an unexpected exception, an error from a servlet filter) are
 * rendered by Spring Boot's error page; this adds the generic {@code code} of their status there too.
 */
@Component
public class CodedErrorAttributes extends DefaultErrorAttributes {
    @Override
    public Map<String, Object> getErrorAttributes(WebRequest webRequest, ErrorAttributeOptions options) {
        Map<String, Object> attributes = super.getErrorAttributes(webRequest, options);
        Object status = attributes.get("status");
        attributes.put("code", ErrorCode.forStatus(status instanceof Integer value ? value : 500).name());
        return attributes;
    }
}
