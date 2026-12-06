import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import { fetchCities, fetchCountries, type CatalogCity, type Country } from "../api";
import { CITY_IDS, PILOT_CITY_COUNTRY, PILOT_COUNTRY_CODES as PILOT_COUNTRIES, cityName } from "../lib/cities";
import { AppText, ChipRow, FilterChip, TextField } from "../theme/ui";

export type LocationValue = {
  countryCode: string | null;
  /** Catalog city id, or null for a custom locality. */
  cityId: string | null;
  /** Free-text name; for a catalog city it is the localised name shown to the person. */
  cityText: string;
  showFlag: boolean;
};

/** Regional-indicator flag for an ISO country code ("MK" → flag). Empty for anything else. */
export function flagEmoji(code: string | null | undefined): string {
  if (!code || !/^[A-Za-z]{2}$/.test(code)) return "";
  return String.fromCodePoint(...code.toUpperCase().split("").map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}

/**
 * Country → city picker backed by the geographic catalog (T11). Launch countries come first; the city list is
 * searched on the server; a place that is not listed is kept as a custom locality.
 */
export function LocationFields({ locale, value, onChange }: { locale: Locale; value: LocationValue; onChange: (next: LocationValue) => void }) {
  const t = getCopy(locale).profileUi;
  const [countries, setCountries] = useState<Country[]>([]);
  const [cities, setCities] = useState<CatalogCity[]>([]);
  const [query, setQuery] = useState("");

  useEffect(() => {
    let live = true;
    fetchCountries(locale)
      .then((list) => live && setCountries(list))
      .catch(() => live && setCountries([]));
    return () => {
      live = false;
    };
  }, [locale]);

  useEffect(() => {
    if (!value.countryCode) {
      setCities([]);
      return;
    }
    let live = true;
    fetchCities(value.countryCode, locale, query, 12)
      .then((list) => live && setCities(list))
      .catch(() => live && setCities([]));
    return () => {
      live = false;
    };
  }, [value.countryCode, locale, query]);

  // Offline or before the catalog loads, the bundled pilot cities keep the picker usable.
  const pilotCities: CatalogCity[] = CITY_IDS.filter((id) => PILOT_CITY_COUNTRY[id] === value.countryCode)
    .map((id) => ({ id, countryCode: PILOT_CITY_COUNTRY[id], name: cityName(locale, id), nameEn: id }))
    .filter((c) => !query.trim() || c.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const shownCities = cities.length > 0 ? cities : pilotCities;
  const shownCountries = countries.length > 0 ? countries.filter((c) => c.launch) : PILOT_COUNTRIES.map((code) => ({ code, name: code, launch: true }));
  return (
    <View style={styles.stack}>
      <AppText variant="label">{t.countryLabel}</AppText>
      <ChipRow
        options={shownCountries.map((c) => ({ value: c.code, label: `${flagEmoji(c.code)} ${c.name}`.trim() }))}
        selected={value.countryCode}
        onToggle={(code) => onChange({ ...value, countryCode: code, cityId: null, cityText: "" })}
        accessibilityLabel={t.countryLabel}
        locale={locale}
        testID="profile-country"
      />
      {value.countryCode ? (
        <>
          <TextField
            label={t.cityPickLabel}
            locale={locale}
            value={query || value.cityText}
            onChangeText={(text) => {
              setQuery(text);
              onChange({ ...value, cityId: null, cityText: text });
            }}
            placeholder={t.citySearchPlaceholder}
            helper={t.cityCustomHelper}
            testID="profile-city-search"
          />
          <ChipRow
            options={shownCities.map((c) => ({ value: c.id, label: c.name }))}
            selected={value.cityId}
            onToggle={(id) => {
              const picked = shownCities.find((c) => c.id === id);
              setQuery("");
              onChange({ ...value, cityId: id, cityText: picked?.name ?? "" });
            }}
            accessibilityLabel={t.cityPickLabel}
            locale={locale}
            testID="profile-city"
          />
        </>
      ) : null}
      <FilterChip
        role="checkbox"
        label={t.showFlagLabel}
        selected={value.showFlag}
        onPress={() => onChange({ ...value, showFlag: !value.showFlag })}
        testID="profile-show-flag"
      />
      <AppText variant="caption" color="textSecondary">
        {t.showFlagHelper}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: 12 } });
