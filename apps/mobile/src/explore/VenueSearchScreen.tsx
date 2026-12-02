import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import { searchVenues, SessionExpiredError, type Activity, type Venue } from "../api";
import { PrimaryButton, ThemedInput as TextInput } from "../theme/components";
import { AppCard, SportSelector, useSportTheme } from "../theme/sportTheme";

/** Venues shown per page. PROPOSED value; the server allows up to 50. */
export const VENUE_PAGE_SIZE = 20;

type Props = {
  locale: Locale;
  activities: Activity[];
  onClose: () => void;
  onSessionExpired: () => void;
};

type Filters = { query: string; city: string; activitySlug?: string };

export function VenueSearchScreen({ locale, activities, onClose, onSessionExpired }: Props) {
  const copy = getCopy(locale);
  const { activeSportId, activeTheme, setActiveSport } = useSportTheme();
  const initialActivity = activities.some((item) => item.slug === activeSportId) ? activeSportId : undefined;
  const [query, setQuery] = useState("");
  const [city, setCity] = useState("");
  const [activitySlug, setActivitySlug] = useState<string | undefined>(initialActivity);
  const [venues, setVenues] = useState<Venue[] | null>(null);
  const [totalItems, setTotalItems] = useState(0);
  const [page, setPage] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(
    async (filters: Filters, nextPage: number) => {
      setLoading(true);
      try {
        const result = await searchVenues({
          query: filters.query.trim().length >= 2 ? filters.query : undefined,
          city: filters.city,
          activitySlug: filters.activitySlug,
          page: nextPage,
          size: VENUE_PAGE_SIZE,
        });
        setVenues((current) => (nextPage === 0 || !current ? result.items : [...current, ...result.items]));
        setTotalItems(result.totalItems);
        setPage(result.page);
        setHasNext(result.hasNext);
        setError("");
      } catch (caught) {
        if (caught instanceof SessionExpiredError) return onSessionExpired();
        setError(copy.venueSearchError);
      } finally {
        setLoading(false);
      }
    },
    [copy.venueSearchError, onSessionExpired],
  );

  useEffect(() => {
    void load({ query: "", city: "", activitySlug: initialActivity }, 0);
    // Only the first page loads automatically; later searches start from the search button.
  }, []);

  function search() {
    void load({ query, city, activitySlug }, 0);
  }

  function activityName(slug: string) {
    return activities.find((item) => item.slug === slug)?.name ?? slug;
  }

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
      <View style={styles.top}>
        <Text style={styles.wordmark}>EKIPA</Text>
        <Pressable accessibilityRole="button" onPress={onClose}>
          <Text style={styles.close}>{copy.close}</Text>
        </Pressable>
      </View>
      <Text style={styles.title}>{copy.venueSearchTitle}</Text>
      <Text style={styles.description}>{copy.venueSearchDescription}</Text>
      <TextInput
        accessibilityLabel={copy.venueSearchPlaceholder}
        value={query}
        onChangeText={setQuery}
        onSubmitEditing={search}
        placeholder={copy.venueSearchPlaceholder}
        returnKeyType="search"
      />
      <TextInput
        accessibilityLabel={copy.searchCity}
        value={city}
        onChangeText={setCity}
        onSubmitEditing={search}
        placeholder={copy.searchCity}
        autoCapitalize="words"
        returnKeyType="search"
      />
      <SportSelector
        activities={activities}
        selectedSportId={activitySlug ?? "all"}
        allLabel={copy.allActivities}
        onSelect={(sportId) => {
          setActiveSport(sportId);
          setActivitySlug(sportId === "all" ? undefined : sportId);
        }}
      />
      <PrimaryButton label={copy.searchButton} icon="magnify" onPress={search} loading={loading && page === 0} />
      {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
      {venues === null ? (
        loading ? <ActivityIndicator color={activeTheme.accent} /> : null
      ) : venues.length === 0 ? (
        <AppCard>
          <Text style={styles.empty}>{copy.venueSearchEmpty}</Text>
        </AppCard>
      ) : (
        <View style={styles.results}>
          <Text style={styles.count}>{copy.venueResultCount.replace("{count}", String(totalItems))}</Text>
          {venues.map((venue) => (
            <AppCard key={venue.id} style={styles.card}>
              <Text style={styles.name}>{venue.name}</Text>
              <Text style={styles.meta}>{venue.address}</Text>
              <Text style={styles.meta}>{venue.city}</Text>
              {venue.activitySlugs.length > 0 ? (
                <Text style={[styles.activities, { color: activeTheme.accent }]}>
                  {venue.activitySlugs.map(activityName).join(" · ")}
                </Text>
              ) : null}
            </AppCard>
          ))}
          {hasNext ? (
            <PrimaryButton
              label={copy.venueLoadMore}
              secondary
              loading={loading}
              onPress={() => void load({ query, city, activitySlug }, page + 1)}
            />
          ) : null}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  screen: { width: "100%", maxWidth: 760, alignSelf: "center", padding: 20, paddingTop: 24, paddingBottom: 48, gap: 12 },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  wordmark: { color: "#FFFFFF", fontSize: 22, fontWeight: "800" },
  close: { color: "#A78BFA", fontWeight: "700", minHeight: 40, textAlignVertical: "center" },
  title: { color: "#FFFFFF", fontSize: 28, fontWeight: "800" },
  description: { color: "#9CA3AF", lineHeight: 20 },
  error: { color: "#FCA5A5" },
  empty: { color: "#9CA3AF" },
  results: { gap: 10 },
  count: { color: "#9CA3AF", fontSize: 12, fontWeight: "700" },
  card: { gap: 4 },
  name: { color: "#FFFFFF", fontSize: 17, fontWeight: "800" },
  meta: { color: "#9CA3AF" },
  activities: { fontWeight: "700", marginTop: 4 },
});
