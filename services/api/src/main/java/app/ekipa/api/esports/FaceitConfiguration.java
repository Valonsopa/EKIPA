package app.ekipa.api.esports;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Chooses the FACEIT client: the HTTP client only when APP_FACEIT_API_KEY is set. */
@Configuration
public class FaceitConfiguration {
    private static final Logger log = LoggerFactory.getLogger(FaceitConfiguration.class);

    @Bean
    FaceitClient faceitClient(
            @Value("${app.faceit.api-key:}") String apiKey,
            @Value("${app.faceit.base-url:https://open.faceit.com/data/v4}") String baseUrl,
            @Value("${app.faceit.timeout:PT3S}") Duration timeout,
            ObjectMapper objectMapper) {
        if (apiKey == null || apiKey.isBlank()) {
            log.info("APP_FACEIT_API_KEY is not set; FACEIT stats are unavailable");
            return new UnavailableFaceitClient();
        }
        return new HttpFaceitClient(apiKey.strip(), baseUrl, timeout, objectMapper);
    }
}
