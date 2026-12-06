package app.ekipa.api.catalog;

/** A city in the geographic catalog; {@code name} is in the requested language, {@code nameEn} is the canonical name stored on matches and venues. */
public record CityResponse(String id, String countryCode, String name, String nameEn) {
}
