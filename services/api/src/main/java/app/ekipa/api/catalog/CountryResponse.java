package app.ekipa.api.catalog;

/** A country in the geographic catalog; {@code name} is in the requested language, {@code launch} marks launch countries. */
public record CountryResponse(String code, String name, boolean launch) {
}
