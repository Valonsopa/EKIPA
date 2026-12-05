import { useCallback, useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import { searchVenues, SessionExpiredError, type Activity, type Venue } from "../api";
import { describeError } from "../i18n/errorMessages";
import { CITY_IDS, CITY_SERVER_NAMES, cityName, displayCity, type CityId } from "../lib/cities";
import {
  AppText,
  Button,
  ChipRow,
  EmptyState,
  ErrorState,
  LoadingState,
  RowGroup,
  Screen,
  TextField,
  VenueRow,
  fill,
  plural,
  space,
} from "../theme";

/** Venues shown per page. PROPOSED value; the server allows up to 50. */
export const VENUE_PAGE_SIZE = 20;
const ALL = "";

type Props = {
  locale: Locale;
  activities: readonly Activity[];
  /** Header back button to the real parent. */
  back: { onPress: () => void; accessibilityLabel: string };
  onSessionExpired: () => void;
  /** Starts with the Home city selected (the user can switch to "Any city"). */
  initialCity?: CityId | null;
  /** Opens "create a match" with this venue as the place. */
  onCreateMatch?: (venue: Venue) => void;
  /** Opens "create a match" with no venue: the empty state offers it when no listed venue fits. */
  onCreateWithoutVenue?: () => void;
};

type Filters = { query: string; city: CityId | null; activitySlug: string | null };

/** Venue search: name, city and sport filters; each venue offers "Create a match here". */
export function VenueSearchScreen({ locale, activities, back, onSessionExpired, initialCity = null, onCreateMatch, onCreateWithoutVenue }: Props) {
  const copy = getCopy(locale);
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<Filters>({ query: "", city: initialCity, activitySlug: null });
  const [venues, setVenues] = useState<Venue[] | null>(null);
  const [totalItems, setTotalItems] = useState(0);
  const [page, setPage] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(
    async (current: Filters, nextPage: number) => {
      setLoading(true);
      try {
        const result = await searchVenues({
          query: current.query.trim().length >= 2 ? current.query.trim() : undefined,
          city: current.city ? CITY_SERVER_NAMES[current.city] : undefined,
          activitySlug: current.activitySlug ?? undefined,
          page: nextPage,
          size: VENUE_PAGE_SIZE,
        });
        setVenues((existing) => (nextPage === 0 || !existing ? result.items : [...existing, ...result.items]));
        setTotalItems(result.totalItems);
        setPage(result.page);
        setHasNext(result.hasNext);
        setError("");
      } catch (caught) {
        if (caught instanceof SessionExpiredError) return onSessionExpired();
        setError(describeError(caught, copy, copy.venueSearchError).message);
      } finally {
        setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, onSessionExpired],
  );

  useEffect(() => {
    void load(filters, 0);
  }, [filters, load]);

  function activityName(slug: string) {
    return activities.find((item) => item.slug === slug)?.name ?? slug;
  }

  return (
    <Screen header={{ title: copy.venueSearchTitle, back }} bottom="safeArea" keyboardAvoiding testID="venues-screen">
      <View style={styles.sections}>
        <AppText color="textSecondary">{copy.venueSearchDescription}</AppText>
        <TextField
          label={copy.venueUi.nameLabel}
          locale={locale}
          optional
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={() => setFilters((current) => ({ ...current, query }))}
          placeholder={copy.venueSearchPlaceholder}
          returnKeyType="search"
          maxLength={50}
          showCounter="never"
          testID="venue-name"
        />
        <Button variant="secondary" label={copy.searchButton} onPress={() => setFilters((current) => ({ ...current, query }))} />
        <ChipRow
          options={[{ value: ALL, label: copy.search.cityAll }, ...CITY_IDS.map((id) => ({ value: id, label: cityName(locale, id) }))]}
          selected={filters.city ?? ALL}
          onToggle={(value) => setFilters((current) => ({ ...current, city: value === ALL ? null : (value as CityId) }))}
          accessibilityLabel={copy.searchCity}
          locale={locale}
          testID="venue-city"
        />
        <ChipRow
          options={[{ value: ALL, label: copy.search.sportAll }, ...activities.map((activity) => ({ value: activity.slug, label: activity.name }))]}
          selected={filters.activitySlug ?? ALL}
          onToggle={(value) =>
            setFilters((current) => ({ ...current, activitySlug: value === ALL || value === current.activitySlug ? null : value }))
          }
          accessibilityLabel={copy.search.sportLabel}
          locale={locale}
          testID="venue-sport"
        />

        {error ? (
          <ErrorState locale={locale} message={error} onRetry={() => void load(filters, 0)} />
        ) : venues === null ? (
          <LoadingState locale={locale} rows={3} />
        ) : venues.length === 0 ? (
          <EmptyState
            title={copy.venueSearchEmpty}
            icon="venue"
            action={
              filters.city || filters.activitySlug || filters.query.trim()
                ? {
                    label: copy.ui.clearFilters,
                    onPress: () => {
                      setQuery("");
                      setFilters({ query: "", city: null, activitySlug: null });
                    },
                  }
                : onCreateWithoutVenue
                  ? { label: copy.home.createMatch, onPress: onCreateWithoutVenue }
                  : undefined
            }
            secondaryAction={
              onCreateWithoutVenue && (filters.city || filters.activitySlug || filters.query.trim())
                ? { label: copy.home.createMatch, onPress: onCreateWithoutVenue }
                : undefined
            }
            testID="venues-empty"
          />
        ) : (
          <View style={styles.venue}>
            <AppText variant="caption" color="textSecondary">
              {plural(locale, totalItems, { one: copy.venueResultCountOne, other: copy.venueResultCountOther }, {}, "count")}
            </AppText>
            <RowGroup>
              {venues.map((venue) => (
                <VenueRow
                  key={venue.id}
                  locale={locale}
                  name={venue.name}
                  area={[venue.address, displayCity(locale, venue.city)].filter(Boolean).join(" · ")}
                  details={venue.activitySlugs.map(activityName).join(" · ")}
                  action={
                    onCreateMatch ? (
                      <Button variant="tertiary" size="sm" fullWidth={false} icon="create" label={copy.search.createHere} onPress={() => onCreateMatch(venue)} />
                    ) : undefined
                  }
                  testID={`venue-${venue.id}`}
                />
              ))}
            </RowGroup>
            {hasNext ? (
              <Button
                variant="secondary"
                label={copy.venueLoadMore}
                onPress={() => void load(filters, page + 1)}
                loading={loading}
                testID="venue-load-more"
              />
            ) : null}
          </View>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  sections: { gap: space[4], paddingTop: space[2] },
  venue: { gap: space[2] },
});
