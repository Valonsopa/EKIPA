package app.ekipa.api.catalog;

import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import app.ekipa.api.error.FieldErrorCode;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/v1")
public class GeoCatalogController {
    private static final List<String> SUPPORTED_LOCALES = List.of("sq", "mk", "en");
    private final GeoCatalogService catalog;

    public GeoCatalogController(GeoCatalogService catalog) {
        this.catalog = catalog;
    }

    @GetMapping("/countries")
    public List<CountryResponse> countries(@RequestParam(defaultValue = "en") String locale) {
        return catalog.countries(requireSupportedLocale(locale));
    }

    @GetMapping("/countries/{code}/cities")
    public List<CityResponse> cities(
            @PathVariable String code,
            @RequestParam(required = false) String query,
            @RequestParam(defaultValue = "en") String locale,
            @RequestParam(defaultValue = "" + GeoCatalogService.DEFAULT_LIMIT) int limit) {
        String country = code.toUpperCase(java.util.Locale.ROOT);
        if (!catalog.countryExists(country)) {
            throw new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, "Country not found");
        }
        if (query != null && query.length() > 80) {
            throw ApiException.invalidField("query", FieldErrorCode.TOO_LONG);
        }
        return catalog.cities(country, query, requireSupportedLocale(locale), limit);
    }

    @GetMapping("/cities/{id}")
    public CityResponse city(@PathVariable String id, @RequestParam(defaultValue = "en") String locale) {
        return catalog.city(id, requireSupportedLocale(locale))
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, "City not found"));
    }

    private String requireSupportedLocale(String locale) {
        if (!SUPPORTED_LOCALES.contains(locale)) {
            throw ApiException.invalidField("locale", FieldErrorCode.INVALID_FORMAT);
        }
        return locale;
    }
}
