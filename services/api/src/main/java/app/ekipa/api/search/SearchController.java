package app.ekipa.api.search;

import app.ekipa.api.availability.AvailabilityMode;
import app.ekipa.api.profile.UserRateLimitService;
import app.ekipa.api.security.AuthPrincipal;
import java.time.Duration;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/v1/search")
public class SearchController {
    private static final List<String> SUPPORTED_LOCALES = List.of("sq", "mk", "en");

    private final SearchService searchService;
    private final UserRateLimitService rateLimitService;

    public SearchController(SearchService searchService, UserRateLimitService rateLimitService) {
        this.searchService = searchService;
        this.rateLimitService = rateLimitService;
    }

    @GetMapping
    public List<SearchResult> search(
            @AuthenticationPrincipal AuthPrincipal principal,
            @RequestParam("q") String query,
            @RequestParam(value = "type", required = false) SearchResultType type,
            @RequestParam(value = "activity", required = false) String activitySlug,
            @RequestParam(value = "city", required = false) String city,
            @RequestParam(value = "mode", required = false) AvailabilityMode availabilityMode,
            @RequestParam(value = "locale", defaultValue = "sq") String locale) {
        if (!SUPPORTED_LOCALES.contains(locale)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported locale");
        }
        rateLimitService.consume(principal.userId(), "unified-search", 30, Duration.ofMinutes(1));
        return searchService.search(principal.userId(), query, type, activitySlug, city, availabilityMode, locale);
    }
}
