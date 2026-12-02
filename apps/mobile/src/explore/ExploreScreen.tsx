import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useMemo } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import type { Activity } from "../api";
import {
  ActivityCard,
  PrimaryButton,
  type NavigationTab,
} from "../theme/components";
import { AppCard, SportSelector, useSportTheme } from "../theme/sportTheme";

type Props = {
  locale: Locale;
  activities: Activity[];
  onSearch: () => void;
  onMatches: () => void;
  onCasualSquads: () => void;
  onOfficialTeams: () => void;
  onVenues: () => void;
};

export function ExploreScreen({
  locale,
  activities,
  onSearch,
  onMatches,
  onCasualSquads,
  onOfficialTeams,
  onVenues,
}: Props) {
  const copy = getCopy(locale);
  const { activeSportId, setActiveSport, activeTheme } = useSportTheme();
  const visibleActivities = useMemo(() => {
    if (activeSportId === "all" || !activities.some((activity) => activity.slug === activeSportId)) {
      return activities;
    }
    return activities.filter((activity) => activity.slug === activeSportId);
  }, [activeSportId, activities]);

  return (
    <View style={styles.screen}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <View style={styles.top}>
          <View style={styles.brand}>
            <MaterialCommunityIcons name="lightning-bolt" size={24} color={activeTheme.accent} />
            <Text style={styles.wordmark}>EKIPA</Text>
          </View>
          <Text style={styles.tagline}>{copy.tagline}</Text>
        </View>

        <AppCard style={styles.hero}>
          <Text style={[styles.eyebrow, { color: activeTheme.accent }]}>{copy.homeEyebrow}</Text>
          <Text style={styles.title}>{copy.homeTitle}</Text>
          <Text style={styles.subtitle}>{copy.homeSubtitle}</Text>
          <PrimaryButton
            label={copy.searchTitle}
            icon="magnify"
            onPress={onSearch}
            style={styles.searchButton}
          />
        </AppCard>

        <View style={styles.sectionHeading}>
          <View>
            <Text style={styles.sectionTitle}>{copy.activitiesTitle}</Text>
            <Text style={styles.sectionCaption}>{copy.activitiesCaption}</Text>
          </View>
          <MaterialCommunityIcons name="tune-variant" size={20} color="#9CA3AF" />
        </View>
        <SportSelector
          activities={activities}
          selectedSportId={activeSportId}
          allLabel={copy.allActivities}
          onSelect={setActiveSport}
        />
        {visibleActivities.length > 0 ? (
          <View style={styles.activityGrid}>
            {visibleActivities.map((activity) => (
              <ActivityCard
                key={activity.slug}
                activity={activity}
                onPress={() => setActiveSport(activity.slug)}
              />
            ))}
          </View>
        ) : (
          <AppCard>
            <Text style={styles.sectionCaption}>{copy.empty}</Text>
          </AppCard>
        )}

        <Text style={styles.quickTitle}>{copy.searchDescription}</Text>
        <View style={styles.actions}>
          <PrimaryButton
            label={copy.matchesTitle}
            icon="calendar-month-outline"
            onPress={onMatches}
            style={styles.actionButton}
          />
          <PrimaryButton
            label={copy.casualSquadsTitle}
            icon="account-group-outline"
            onPress={onCasualSquads}
            secondary
            style={styles.actionButton}
          />
          <PrimaryButton
            label={copy.officialTeamsTitle}
            icon="shield-star-outline"
            onPress={onOfficialTeams}
            secondary
            style={styles.actionButton}
          />
          <PrimaryButton
            label={copy.venueSearchTitle}
            icon="map-marker-outline"
            onPress={onVenues}
            secondary
            style={styles.actionButton}
          />
        </View>
      </ScrollView>
    </View>
  );
}

export function getActiveNavigationTab(
  screen: "explore" | "profile" | "search" | "venues" | "matches" | "squads" | "teams",
): NavigationTab {
  if (screen === "explore") return "home";
  if (screen === "search" || screen === "venues") return "explore";
  if (screen === "matches") return "events";
  if (screen === "teams" || screen === "squads") return "teams";
  return "profile";
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "transparent" },
  scroll: { flex: 1 },
  content: {
    width: "100%",
    maxWidth: 760,
    alignSelf: "center",
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 28,
  },
  top: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", marginBottom: 18 },
  brand: { flexDirection: "row", alignItems: "center", gap: 5 },
  wordmark: { color: "#FFFFFF", fontSize: 22, fontWeight: "900", letterSpacing: 2 },
  tagline: { color: "#9CA3AF", fontSize: 11, fontWeight: "700" },
  hero: { padding: 20, borderRadius: 22 },
  eyebrow: { fontSize: 11, fontWeight: "900", letterSpacing: 1.5 },
  title: { color: "#FFFFFF", fontSize: 28, lineHeight: 34, fontWeight: "900", marginTop: 10 },
  subtitle: { color: "#9CA3AF", fontSize: 14, lineHeight: 21, marginTop: 7 },
  searchButton: { marginTop: 17, alignSelf: "stretch" },
  sectionHeading: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 24 },
  sectionTitle: { color: "#FFFFFF", fontSize: 18, fontWeight: "800" },
  sectionCaption: { color: "#9CA3AF", fontSize: 12, marginTop: 4 },
  activityGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  quickTitle: { color: "#FFFFFF", fontSize: 16, fontWeight: "800", marginTop: 24, marginBottom: 10 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
  actionButton: { flexGrow: 1, flexBasis: "45%" },
});
