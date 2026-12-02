package app.ekipa.api.venue;

import app.ekipa.api.profile.UserRateLimitService;
import app.ekipa.api.security.AuthPrincipal;
import java.time.Duration;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/v1/venues")
public class VenueController {
    private final VenueService venueService;
    private final UserRateLimitService rateLimitService;

    public VenueController(VenueService venueService, UserRateLimitService rateLimitService) {
        this.venueService = venueService;
        this.rateLimitService = rateLimitService;
    }

    @GetMapping
    public VenuePageResponse search(
            @AuthenticationPrincipal AuthPrincipal principal,
            @RequestParam(value = "q", required = false) String query,
            @RequestParam(value = "activity", required = false) String activitySlug,
            @RequestParam(value = "city", required = false) String city,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "" + VenueService.DEFAULT_PAGE_SIZE) int size) {
        rateLimitService.consume(principal.userId(), "venue-search", 30, Duration.ofMinutes(1));
        return venueService.search(query, activitySlug, city, page, size);
    }
}
