import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, StyleSheet, View } from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import {
  blockUser,
  listAvailability,
  listMatches,
  listOfficialTeams,
  searchDiscoveries,
  searchVenues,
  sendFriendRequest,
  SessionExpiredError,
  type IndividualAvailabilityMode,
  type SearchResult,
} from "../api";
import { activityName, useApp } from "../app/AppContext";
import { useBack } from "../app/navigation";
import { describeError } from "../i18n/errorMessages";
import { CITY_IDS, CITY_SERVER_NAMES, cityName, displayCity, type CityId } from "../lib/cities";
import { dayLabel, formatTime, isToday } from "../lib/time";
import { ReportButton } from "../moderation/ReportButton";
import {
  AppText,
  Button,
  ChipRow,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  InlineMessage,
  ListRow,
  LoadingState,
  MatchRow,
  OverflowButton,
  PlayerRow,
  RowGroup,
  Screen,
  TeamRow,
  TextField,
  VenueRow,
  fill,
  pluralCategory,
  space,
  useToast,
} from "../theme";

export type SearchType = "ALL" | "PLAYER" | "AVAILABILITY" | "MATCH" | "TEAM" | "VENUE";
export type SearchFilters = {
  query: string;
  type: SearchType;
  sport: string | null;
  city: CityId | null;
  /** Only used when type is AVAILABILITY. */
  mode: IndividualAvailabilityMode | null;
};
export type FilterKey = "query" | "type" | "sport" | "city" | "mode";

export const EMPTY_FILTERS: SearchFilters = { query: "", type: "ALL", sport: null, city: null, mode: null };
export const QUERY_MIN = 2;
const DEBOUNCE_MS = 350;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const BROWSE_VENUE_PAGE = 20;

/** A result in one shape for every source (search endpoint or browse endpoints). */
export type SearchItem = SearchResult;

const blank = {
  subtitle: null,
  activitySlug: null,
  username: null,
  city: null,
  bio: null,
  mode: null,
  message: null,
  activitySlugs: [],
  availableFrom: null,
  availableUntil: null,
  platform: null,
  matchStartAt: null,
  matchEndAt: null,
  maxPlayers: null,
  participantCount: null,
  availableSpots: null,
} satisfies Omit<SearchResult, "type" | "id" | "title">;

/**
 * Runs a search. With 2+ letters it uses /v1/search; without text it browses the list endpoints so filters
 * alone work (players need a name). Exported for tests.
 */
export async function runSearch(filters: SearchFilters, locale: Locale, now: Date = new Date()): Promise<SearchItem[]> {
  const query = filters.query.trim();
  const city = filters.city ? CITY_SERVER_NAMES[filters.city] : undefined;
  const sport = filters.sport ?? undefined;
  const mode = filters.type === "AVAILABILITY" ? (filters.mode ?? undefined) : undefined;
  if (query.length >= QUERY_MIN) {
    const results = await searchDiscoveries(query, locale, filters.type === "ALL" ? undefined : filters.type, sport, city, mode);
    return results.filter((item) => item.type !== "ACTIVITY");
  }
  const wants = (type: SearchType) => filters.type === "ALL" || filters.type === type;
  const jobs: Promise<SearchItem[]>[] = [];
  if (wants("MATCH")) {
    jobs.push(
      listMatches({ city, activitySlug: sport, from: now.toISOString(), to: new Date(now.getTime() + WEEK_MS).toISOString() }).then((items) =>
        items
          .filter((match) => match.status !== "CANCELLED")
          .map((match) => ({
            ...blank,
            type: "MATCH" as const,
            id: match.id,
            title: match.title,
            subtitle: match.place ?? null,
            activitySlug: match.activitySlug,
            city: match.city ?? null,
            matchStartAt: match.startAt,
            matchEndAt: match.endAt,
            maxPlayers: match.maxPlayers,
            participantCount: match.participantCount,
            availableSpots: match.availableSpots,
          })),
      ),
    );
  }
  if (wants("AVAILABILITY") && !city) {
    jobs.push(
      listAvailability(sport).then((posts) =>
        posts
          .filter((post) => post.status === "OPEN" && (!mode || post.mode === mode))
          .map((post) => ({
            ...blank,
            type: "AVAILABILITY" as const,
            id: post.id,
            title: post.displayName,
            username: post.username,
            activitySlug: post.activitySlug,
            mode: post.mode,
            message: post.message,
          })),
      ),
    );
  }
  if (wants("TEAM")) {
    jobs.push(
      listOfficialTeams(sport, undefined, locale).then((teams) =>
        teams
          .filter((team) => team.status !== "ARCHIVED")
          .map((team) => ({ ...blank, type: "TEAM" as const, id: team.id, title: team.name, activitySlug: team.activitySlug, participantCount: team.memberCount })),
      ),
    );
  }
  if (wants("VENUE")) {
    jobs.push(
      searchVenues({ activitySlug: sport, city, page: 0, size: BROWSE_VENUE_PAGE }).then((page) =>
        page.items.map((venue) => ({
          ...blank,
          type: "VENUE" as const,
          id: venue.id,
          title: venue.name,
          subtitle: venue.address,
          city: venue.city,
          activitySlugs: venue.activitySlugs,
        })),
      ),
    );
  }
  const lists = await Promise.all(jobs);
  return lists.flat();
}

/** The active filters, in the order they are offered for removal. */
export function activeFilters(filters: SearchFilters): FilterKey[] {
  const keys: FilterKey[] = [];
  if (filters.query.trim()) keys.push("query");
  if (filters.type !== "ALL") keys.push("type");
  if (filters.sport) keys.push("sport");
  if (filters.city) keys.push("city");
  if (filters.type === "AVAILABILITY" && filters.mode) keys.push("mode");
  return keys;
}

export function withoutFilter(filters: SearchFilters, key: FilterKey): SearchFilters {
  switch (key) {
    case "query":
      return { ...filters, query: "" };
    case "type":
      return { ...filters, type: "ALL", mode: null };
    case "sport":
      return { ...filters, sport: null };
    case "city":
      return { ...filters, city: null };
    case "mode":
      return { ...filters, mode: null };
  }
}

type Suggestion = { key: FilterKey; count: number };

/** Search: filters start at "All", the play-mode filter only appears for "Looking to play", filters alone search. */
export function SearchScreen() {
  const { locale, activities, push, stack, onSessionExpired } = useApp();
  const copy = getCopy(locale);
  const t = copy.search;
  const toast = useToast();
  const backAction = useBack();
  // Opened from another screen (Friends > Find players) it has a parent to go back to; as the Search tab it is a root.
  const back = stack.length > 1 ? backAction : undefined;
  const [filters, setFilters] = useState<SearchFilters>(EMPTY_FILTERS);
  const [items, setItems] = useState<SearchItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [suggestion, setSuggestion] = useState<Suggestion | null | "none">(null);
  const [requested, setRequested] = useState<Set<string>>(new Set());
  const [actionError, setActionError] = useState<string | null>(null);
  const request = useRef(0);

  const execute = useCallback(
    async (current: SearchFilters) => {
      const id = ++request.current;
      setError(null);
      setSuggestion(null);
      if (current.type === "PLAYER" && current.query.trim().length < QUERY_MIN) {
        setItems([]);
        return;
      }
      try {
        const found = await runSearch(current, locale);
        if (id !== request.current) return;
        setItems(found);
        if (found.length === 0) {
          // Name the filter that removes the most results (spec 10.4), with a one-tap "remove".
          const keys = activeFilters(current);
          const counts = await Promise.all(
            keys.map(async (key) => {
              try {
                const relaxed = withoutFilter(current, key);
                if (relaxed.type === "PLAYER" && relaxed.query.trim().length < QUERY_MIN) return { key, count: 0 };
                return { key, count: (await runSearch(relaxed, locale)).length };
              } catch {
                return { key, count: 0 };
              }
            }),
          );
          if (id !== request.current) return;
          const best = counts.reduce<Suggestion | null>((top, item) => (item.count > (top?.count ?? 0) ? item : top), null);
          setSuggestion(best ?? "none");
        }
      } catch (reason) {
        if (id !== request.current) return;
        if (reason instanceof SessionExpiredError) {
          onSessionExpired();
          return;
        }
        setItems(null);
        setError(describeError(reason, copy, t.loadError).message);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, onSessionExpired],
  );

  // Screen reader users do not see the list change: say when a search came back with nothing.
  useEffect(() => {
    if (items !== null && items.length === 0 && suggestion !== null) {
      AccessibilityInfo.announceForAccessibility?.(t.emptyTitle);
    }
  }, [items, suggestion, t.emptyTitle]);

  useEffect(() => {
    setItems(null);
    const timer = setTimeout(() => void execute(filters), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [execute, filters]);

  function filterLabel(key: FilterKey): string {
    switch (key) {
      case "query":
        return fill(t.queryFilter, { q: filters.query.trim() });
      case "type":
        return typeOptions.find((option) => option.value === filters.type)?.label ?? "";
      case "sport":
        return filters.sport ? activityName(activities, filters.sport) : "";
      case "city":
        return filters.city ? cityName(locale, filters.city) : "";
      case "mode":
        return filters.mode === "PLAYER_LFG" ? t.modeLfg : t.modeLtp;
    }
  }

  const typeOptions: { value: SearchType; label: string }[] = [
    { value: "ALL", label: t.typeAll },
    { value: "PLAYER", label: t.typePlayers },
    { value: "AVAILABILITY", label: t.typeAvailability },
    { value: "MATCH", label: t.typeMatches },
    { value: "TEAM", label: t.typeTeams },
    { value: "VENUE", label: t.typeVenues },
  ];

  async function addFriend(userId: string) {
    setActionError(null);
    try {
      await sendFriendRequest(userId);
      setRequested((current) => new Set(current).add(userId));
      toast.show(t.friendRequestSent);
    } catch (reason) {
      if (reason instanceof SessionExpiredError) onSessionExpired();
      else setActionError(describeError(reason, copy, t.actionFailed).message);
    }
  }

  const hasFilters = activeFilters(filters).length > 0;
  const now = new Date();

  return (
    <Screen header={{ title: copy.ui.tabSearch, back }} keyboardAvoiding testID="search-screen">
      <View style={styles.sections}>
        <View style={styles.stack}>
          <TextField
            label={t.queryLabel}
            locale={locale}
            optional
            value={filters.query}
            onChangeText={(query) => setFilters((current) => ({ ...current, query }))}
            placeholder={t.queryPlaceholder}
            helper={t.queryHelper}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            maxLength={50}
            showCounter="never"
            testID="search-query"
          />
          <FilterGroup label={t.typeLabel}>
            <ChipRow
              options={typeOptions}
              selected={filters.type}
              onToggle={(type) => setFilters((current) => ({ ...current, type, mode: type === "AVAILABILITY" ? current.mode : null }))}
              accessibilityLabel={t.typeLabel}
              locale={locale}
              testID="search-type"
            />
          </FilterGroup>
          <FilterGroup label={t.sportLabel}>
            <ChipRow
              options={[{ value: "", label: t.sportAll }, ...activities.map((activity) => ({ value: activity.slug, label: activity.name }))]}
              selected={filters.sport ?? ""}
              onToggle={(slug) => setFilters((current) => ({ ...current, sport: slug === "" || slug === current.sport ? null : slug }))}
              accessibilityLabel={t.sportLabel}
              locale={locale}
              testID="search-sport"
            />
          </FilterGroup>
          <FilterGroup label={t.cityLabel}>
            <ChipRow
              options={[{ value: "", label: t.cityAll }, ...CITY_IDS.map((id) => ({ value: id, label: cityName(locale, id) }))]}
              selected={filters.city ?? ""}
              onToggle={(value) =>
                setFilters((current) => ({ ...current, city: value === "" || value === current.city ? null : (value as CityId) }))
              }
              accessibilityLabel={t.cityLabel}
              locale={locale}
              testID="search-city"
            />
          </FilterGroup>
          {filters.type === "AVAILABILITY" ? (
            <FilterGroup label={t.modeLabel}>
              <ChipRow
                options={[
                  { value: "", label: t.modeAll },
                  { value: "PLAYER_LFG", label: t.modeLfg },
                  { value: "INDIVIDUAL_LTP", label: t.modeLtp },
                ]}
                selected={filters.mode ?? ""}
                onToggle={(value) =>
                  setFilters((current) => ({ ...current, mode: value === "" ? null : (value as IndividualAvailabilityMode) }))
                }
                accessibilityLabel={t.modeLabel}
                locale={locale}
                testID="search-mode"
              />
            </FilterGroup>
          ) : null}
        </View>

        {actionError ? <InlineMessage tone="error" message={actionError} /> : null}

        <View accessibilityLiveRegion="polite">
        {filters.type === "PLAYER" && filters.query.trim().length < QUERY_MIN ? (
          <InlineMessage tone="info" message={t.playersNeedName} testID="search-need-name" />
        ) : error ? (
          <ErrorState locale={locale} message={error} onRetry={() => void execute(filters)} />
        ) : items === null ? (
          <LoadingState locale={locale} rows={4} variant="list" />
        ) : items.length === 0 ? (
          <EmptyState
            title={t.emptyTitle}
            body={
              suggestion && suggestion !== "none"
                ? fill(pluralCategory(locale, suggestion.count) === "one" ? t.emptyNarrowestOne : t.emptyNarrowestOther, {
                    filter: filterLabel(suggestion.key),
                    n: suggestion.count,
                  })
                : t.emptyFallback
            }
            action={
              suggestion && suggestion !== "none"
                ? {
                    label: fill(t.removeFilter, { filter: filterLabel(suggestion.key) }),
                    onPress: () => setFilters((current) => withoutFilter(current, suggestion.key)),
                  }
                : undefined
            }
            secondaryAction={hasFilters ? { label: copy.ui.clearFilters, onPress: () => setFilters(EMPTY_FILTERS) } : undefined}
            testID="search-empty"
          />
        ) : (
          <RowGroup>
            {items.map((item) => (
              <ResultRow
                key={`${item.type}-${item.id}`}
                item={item}
                now={now}
                requested={requested.has(item.id)}
                onAddFriend={() => void addFriend(item.id)}
                onOpenMatch={() => push({ name: "matchDetail", matchId: item.id })}
                onVenue={() =>
                  push({ name: "matchCreate", venue: { id: item.id, name: item.title, city: item.city ?? "" } })
                }
                onTeam={() => push({ name: "teams" })}
                onError={setActionError}
              />
            ))}
          </RowGroup>
        )}
        </View>
      </View>
    </Screen>
  );
}

function FilterGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.group}>
      <AppText variant="label" color="textSecondary">
        {label}
      </AppText>
      {children}
    </View>
  );
}

function ResultRow({
  item,
  now,
  requested,
  onAddFriend,
  onOpenMatch,
  onVenue,
  onTeam,
  onError,
}: {
  item: SearchItem;
  now: Date;
  requested: boolean;
  onAddFriend: () => void;
  onOpenMatch: () => void;
  onVenue: () => void;
  onTeam: () => void;
  onError: (message: string) => void;
}) {
  const { locale, activities, me, onSessionExpired } = useApp();
  const copy = getCopy(locale);
  const t = copy.search;
  const toast = useToast();
  const [reporting, setReporting] = useState(false);
  // "..." opens a small menu (Report, Block); it never opens the report form by itself.
  const [menuOpen, setMenuOpen] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const sport = item.activitySlug ? { slug: item.activitySlug, name: activityName(activities, item.activitySlug) } : null;
  switch (item.type) {
    case "MATCH":
      if (!item.matchStartAt || !sport) return <ListRow title={item.title} onPress={onOpenMatch} />;
      return (
        <MatchRow
          locale={locale}
          time={formatTime(locale, item.matchStartAt)}
          dayLabel={dayLabel(locale, item.matchStartAt, now)}
          isToday={isToday(item.matchStartAt, now)}
          title={item.title}
          sport={sport}
          place={[item.subtitle, item.city ? displayCity(locale, item.city) : null].filter(Boolean).join(" · ") || undefined}
          taken={item.participantCount ?? 0}
          capacity={item.maxPlayers ?? 0}
          onPress={onOpenMatch}
          testID={`search-match-${item.id}`}
        />
      );
    case "PLAYER":
      if (blocked) return null;
      return (
        <View>
          <PlayerRow
            locale={locale}
            displayName={item.title}
            username={item.username ?? ""}
            city={item.city ? displayCity(locale, item.city) : undefined}
            trailing={
              item.id === me?.id ? undefined : requested ? (
                <AppText variant="caption" color="textSecondary">
                  {t.requested}
                </AppText>
              ) : (
                <Button variant="secondary" size="sm" fullWidth={false} label={t.addFriend} accessibilityLabel={`${t.addFriend}, ${item.title}`} onPress={onAddFriend} />
              )
            }
            onMore={item.id === me?.id ? undefined : () => setMenuOpen((current) => !current)}
            testID={`search-player-${item.id}`}
          />
          {item.id === me?.id ? null : (
            <>
              {menuOpen && !reporting ? (
                <View style={styles.menu} testID={`search-player-${item.id}-menu`}>
                  <Button
                    size="sm"
                    variant="secondary"
                    fullWidth={false}
                    icon="report"
                    label={copy.report}
                    accessibilityLabel={`${copy.report}, ${item.title}`}
                    onPress={() => {
                      setMenuOpen(false);
                      setReporting(true);
                    }}
                    testID={`search-player-${item.id}-report`}
                  />
                  <Button
                    size="sm"
                    variant="destructiveSecondary"
                    fullWidth={false}
                    icon="block"
                    label={copy.blockUser}
                    accessibilityLabel={`${copy.blockUser}, ${item.title}`}
                    onPress={() => setBlockOpen(true)}
                    testID={`search-player-${item.id}-block`}
                  />
                </View>
              ) : null}
              <ReportButton locale={locale} targetType="USER" targetId={item.id} onSessionExpired={onSessionExpired} open={reporting} onOpenChange={setReporting} />
              <ConfirmDialog
                visible={blockOpen}
                title={copy.blockTitle}
                body={fill(copy.blockConfirmation, { name: item.title })}
                confirmLabel={copy.blockUser}
                cancelLabel={copy.profileUi.keep}
                destructive
                onCancel={() => setBlockOpen(false)}
                onConfirm={() => {
                  setBlockOpen(false);
                  setMenuOpen(false);
                  blockUser(item.id)
                    .then(() => {
                      setBlocked(true);
                      toast.show(copy.socialUpdated);
                    })
                    .catch((reason: unknown) => {
                      if (reason instanceof SessionExpiredError) onSessionExpired();
                      else onError(describeError(reason, copy, t.actionFailed).message);
                    });
                }}
                testID={`search-player-${item.id}-confirm`}
              />
            </>
          )}
        </View>
      );
    case "AVAILABILITY":
      return (
        <View>
          <ListRow
            title={item.title}
            subtitle={fill(t.lookingFor, {
              sport: sport?.name ?? "",
              mode: item.mode === "PLAYER_LFG" ? t.modeLfg : t.modeLtp,
            })}
            meta={item.message ?? (item.username ? `@${item.username}` : undefined)}
            trailing={
              <OverflowButton
                accessibilityLabel={copy.report}
                onPress={() => setReporting((current) => !current)}
                testID={`search-availability-${item.id}-more`}
              />
            }
            testID={`search-availability-${item.id}`}
          />
          <ReportButton locale={locale} targetType="POST" targetId={item.id} onSessionExpired={onSessionExpired} open={reporting} onOpenChange={setReporting} />
        </View>
      );
    case "TEAM":
      return sport ? (
        <TeamRow locale={locale} name={item.title} sport={sport} memberCount={item.participantCount ?? undefined} onPress={onTeam} testID={`search-team-${item.id}`} />
      ) : (
        <ListRow title={item.title} onPress={onTeam} />
      );
    case "VENUE":
      return (
        <VenueRow
          locale={locale}
          name={item.title}
          area={[item.subtitle, item.city ? displayCity(locale, item.city) : null].filter(Boolean).join(" · ")}
          details={item.activitySlugs.map((slug) => activityName(activities, slug)).join(", ") || undefined}
          onPress={onVenue}
          testID={`search-venue-${item.id}`}
        />
      );
    default:
      return null;
  }
}

const styles = StyleSheet.create({
  sections: { gap: space[6], paddingTop: space[2] },
  stack: { gap: space[4] },
  group: { gap: space[2] },
  menu: { flexDirection: "row", flexWrap: "wrap", gap: space[1], paddingHorizontal: space[4], paddingBottom: space[3] },
});
