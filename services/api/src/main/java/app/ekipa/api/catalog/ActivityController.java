package app.ekipa.api.catalog;

import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

@RestController
@RequestMapping("/v1/activities")
public class ActivityController {
    private static final List<String> SUPPORTED_LOCALES = List.of("sq", "mk", "en");
    private final ActivityService activityService;

    public ActivityController(ActivityService activityService) {
        this.activityService = activityService;
    }

    @GetMapping
    public List<ActivityResponse> list(@RequestParam(defaultValue = "sq") String locale) {
        return activityService.findAll(requireSupportedLocale(locale));
    }

    @GetMapping("/{slug}")
    public ActivityResponse get(@PathVariable String slug,
                                @RequestParam(defaultValue = "sq") String locale) {
        return activityService.findBySlug(slug, requireSupportedLocale(locale));
    }

    private String requireSupportedLocale(String locale) {
        if (!SUPPORTED_LOCALES.contains(locale)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported locale");
        }
        return locale;
    }
}
