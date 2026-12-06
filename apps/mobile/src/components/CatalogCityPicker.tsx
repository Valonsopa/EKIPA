import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import { fetchCities, fetchCountries, type CatalogCity, type Country } from "../api";
import { PILOT_COUNTRY_CODES } from "../lib/cities";
import { flagEmoji } from "../profile/LocationFields";
import { AppText, ChipRow, TextField } from "../theme/ui";

/**
 * Any city of the geographic catalog (T11), for places beyond the three pilot cities: pick a launch country, search,
 * pick a city. `selected` is the catalog id of the chosen city. Offline the list stays empty and the caller keeps its
 * pilot-city chips.
 */
export function CatalogCityPicker({
  locale,
  selected,
  onPick,
  testID = "catalog-city",
}: {
  locale: Locale;
  selected: string | null;
  onPick: (city: CatalogCity) => void;
  testID?: string;
}) {
  const t = getCopy(locale).profileUi;
  const [countries, setCountries] = useState<Country[]>([]);
  const [country, setCountry] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [cities, setCities] = useState<CatalogCity[]>([]);

  useEffect(() => {
    let live = true;
    fetchCountries(locale)
      .then((list) => live && setCountries(list.filter((c) => c.launch)))
      .catch(() => live && setCountries([]));
    return () => {
      live = false;
    };
  }, [locale]);

  useEffect(() => {
    if (!country) {
      setCities([]);
      return;
    }
    let live = true;
    fetchCities(country, locale, query, 12)
      .then((list) => live && setCities(list))
      .catch(() => live && setCities([]));
    return () => {
      live = false;
    };
  }, [country, locale, query]);

  const shownCountries = countries.length > 0 ? countries : PILOT_COUNTRY_CODES.map((code) => ({ code, name: code, launch: true }));
  return (
    <View style={styles.stack} testID={testID}>
      <AppText variant="label">{t.countryLabel}</AppText>
      <ChipRow
        options={shownCountries.map((c) => ({ value: c.code, label: `${flagEmoji(c.code)} ${c.name}`.trim() }))}
        selected={country}
        onToggle={(code) => {
          setCountry(code);
          setQuery("");
        }}
        accessibilityLabel={t.countryLabel}
        locale={locale}
        testID={`${testID}-country`}
      />
      {country ? (
        <>
          <TextField
            label={t.cityPickLabel}
            locale={locale}
            value={query}
            onChangeText={setQuery}
            placeholder={t.citySearchPlaceholder}
            testID={`${testID}-search`}
          />
          <ChipRow
            options={cities.map((c) => ({ value: c.id, label: c.name }))}
            selected={selected}
            onToggle={(id) => {
              const city = cities.find((c) => c.id === id);
              if (city) onPick(city);
            }}
            accessibilityLabel={t.cityPickLabel}
            locale={locale}
            testID={`${testID}-list`}
          />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: 12 } });
