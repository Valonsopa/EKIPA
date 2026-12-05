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

export function FilterGroup({ label, children }: { label: string; children: ReactNode }) {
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

type FrameProps = {
  visible: boolean;
  title: string;
  resetLabel: string;
  applyLabel: string;
  onReset: () => void;
  onClose: () => void;
  testID: string;
  children: ReactNode;
};

/** The bottom sheet around filter groups: title, Reset, the groups, and a "Show results" button. */
export function FilterSheetFrame({ visible, title, resetLabel, applyLabel, onReset, onClose, testID, children }: FrameProps) {
  const reduced = useReducedMotion();
  return (
    <Modal visible={visible} transparent animationType={reduced ? "none" : "slide"} onRequestClose={onClose} statusBarTranslucent testID={testID}>
      <View style={styles.root}>
        <Pressable style={styles.scrim} onPress={onClose} accessible={false} importantForAccessibility="no" />
        <View style={styles.sheet} accessibilityViewIsModal>
          <View style={styles.handle} />
          <View style={styles.titleRow}>
            <AppText variant="headline" accessibilityRole="header">
              {title}
            </AppText>
            <Button variant="tertiary" size="sm" fullWidth={false} label={resetLabel} onPress={onReset} testID={`${testID}-reset`} />
          </View>
          <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>
          <Button label={applyLabel} onPress={onClose} testID={`${testID}-apply`} />
        </View>
      </View>
    </Modal>
  );
}

/** The search filters in a bottom sheet. Choices apply at once; "Show results" just closes it. */
export function FilterSheet({ visible, locale, filters, activities, onChange, onReset, onClose }: Props) {
  const t = getCopy(locale).search;
  const types: { value: SearchType; label: string }[] = [
    { value: "ALL", label: t.typeAll },
    { value: "PLAYER", label: t.typePlayers },
    { value: "AVAILABILITY", label: t.typeAvailability },
    { value: "MATCH", label: t.typeMatches },
    { value: "TEAM", label: t.typeTeams },
    { value: "VENUE", label: t.typeVenues },
  ];
  return (
    <FilterSheetFrame
      visible={visible}
      title={t.filtersTitle}
      resetLabel={t.filtersReset}
      applyLabel={t.filtersApply}
      onReset={onReset}
      onClose={onClose}
      testID="search-filters"
    >
            <FilterGroup label={t.typeLabel}>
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
            </FilterGroup>
            {filters.type === "AVAILABILITY" ? (
              <FilterGroup label={t.modeLabel}>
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
              </FilterGroup>
            ) : null}
            <FilterGroup label={t.sportLabel}>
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
            </FilterGroup>
            <FilterGroup label={t.cityLabel}>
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
            </FilterGroup>
    </FilterSheetFrame>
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
