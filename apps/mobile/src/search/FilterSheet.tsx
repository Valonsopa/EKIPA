import type { ReactNode } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import type { IndividualAvailabilityMode } from "../api";
import { CITY_IDS, cityName, type CityId } from "../lib/cities";
import { AppText, Button, FilterChip, useReducedMotion } from "../theme";
import { color, elevation, radius, space } from "../theme/tokens";
import type { SearchFilters, SearchType } from "./SearchScreen";

type Props = {
  visible: boolean;
  locale: Locale;
  filters: SearchFilters;
  activities: ReadonlyArray<{ slug: string; name: string }>;
  onChange: (next: SearchFilters) => void;
  onReset: () => void;
  onClose: () => void;
};

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.group}>
      <AppText variant="label" color="textSecondary">
        {label}
      </AppText>
      <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {children}
      </View>
    </View>
  );
}

/** The search filters in a bottom sheet. Choices apply at once; "Show results" just closes it. */
export function FilterSheet({ visible, locale, filters, activities, onChange, onReset, onClose }: Props) {
  const t = getCopy(locale).search;
  const reduced = useReducedMotion();
  const types: { value: SearchType; label: string }[] = [
    { value: "ALL", label: t.typeAll },
    { value: "PLAYER", label: t.typePlayers },
    { value: "AVAILABILITY", label: t.typeAvailability },
    { value: "MATCH", label: t.typeMatches },
    { value: "TEAM", label: t.typeTeams },
    { value: "VENUE", label: t.typeVenues },
  ];
  return (
    <Modal visible={visible} transparent animationType={reduced ? "none" : "slide"} onRequestClose={onClose} statusBarTranslucent testID="search-filters">
      <View style={styles.root}>
        <Pressable style={styles.scrim} onPress={onClose} accessible={false} importantForAccessibility="no" />
        <View style={styles.sheet} accessibilityViewIsModal>
          <View style={styles.handle} />
          <View style={styles.titleRow}>
            <AppText variant="headline" accessibilityRole="header">
              {t.filtersTitle}
            </AppText>
            <Button variant="tertiary" size="sm" fullWidth={false} label={t.filtersReset} onPress={onReset} testID="search-filters-reset" />
          </View>
          <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} showsVerticalScrollIndicator={false}>
            <Group label={t.typeLabel}>
              {types.map((option) => (
                <FilterChip
                  key={option.value}
                  label={option.label}
                  selected={filters.type === option.value}
                  onPress={() =>
                    onChange({ ...filters, type: option.value, mode: option.value === "AVAILABILITY" ? filters.mode : null })
                  }
                  testID={`search-type-${option.value}`}
                />
              ))}
            </Group>
            {filters.type === "AVAILABILITY" ? (
              <Group label={t.modeLabel}>
                {(
                  [
                    [null, t.modeAll],
                    ["PLAYER_LFG", t.modeLfg],
                    ["INDIVIDUAL_LTP", t.modeLtp],
                  ] as [IndividualAvailabilityMode | null, string][]
                ).map(([value, label]) => (
                  <FilterChip
                    key={value ?? "all"}
                    label={label}
                    selected={filters.mode === value}
                    onPress={() => onChange({ ...filters, mode: value })}
                    testID={`search-mode-${value ?? "ALL"}`}
                  />
                ))}
              </Group>
            ) : null}
            <Group label={t.sportLabel}>
              <FilterChip label={t.sportAll} selected={filters.sport === null} onPress={() => onChange({ ...filters, sport: null })} testID="search-sport-ALL" />
              {activities.map((activity) => (
                <FilterChip
                  key={activity.slug}
                  label={activity.name}
                  selected={filters.sport === activity.slug}
                  onPress={() => onChange({ ...filters, sport: filters.sport === activity.slug ? null : activity.slug })}
                  testID={`search-sport-${activity.slug}`}
                />
              ))}
            </Group>
            <Group label={t.cityLabel}>
              <FilterChip label={t.cityAll} selected={filters.city === null} onPress={() => onChange({ ...filters, city: null })} testID="search-city-ALL" />
              {CITY_IDS.map((id: CityId) => (
                <FilterChip
                  key={id}
                  label={cityName(locale, id)}
                  selected={filters.city === id}
                  onPress={() => onChange({ ...filters, city: filters.city === id ? null : id })}
                  testID={`search-city-${id}`}
                />
              ))}
            </Group>
          </ScrollView>
          <Button label={t.filtersApply} onPress={onClose} testID="search-filters-apply" />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: "flex-end" },
  scrim: { ...(StyleSheet.absoluteFill as object), backgroundColor: color.scrim },
  sheet: {
    maxHeight: "85%",
    backgroundColor: color.surface,
    borderTopLeftRadius: radius.md,
    borderTopRightRadius: radius.md,
    paddingHorizontal: space[5],
    paddingTop: space[2],
    paddingBottom: space[6],
    gap: space[3],
    ...elevation[2],
  },
  handle: { alignSelf: "center", width: 40, height: 4, borderRadius: radius.full, backgroundColor: color.borderStrong },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  body: { flexGrow: 0 },
  bodyContent: { gap: space[5], paddingVertical: space[2] },
  group: { gap: space[2] },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space[2] },
});
