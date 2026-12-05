import { useCallback, useEffect, useState } from "react";
import { RefreshControl, StyleSheet, View } from "react-native";
import { getCopy } from "@ekipa/i18n";
import {
  cancelMatchInvitation,
  listMatches,
  listMatchInvitations,
  respondToMatchInvitation,
  SessionExpiredError,
  type Match,
  type MatchInvitation,
} from "../api";
import { useApp } from "../app/AppContext";
import { describeError } from "../i18n/errorMessages";
import { CITY_SERVER_NAMES, cityName } from "../lib/cities";
import { addDays, atTime, dayKey } from "../lib/time";
import { AppliedChips } from "../search/AppliedChips";
import { FilterGroup, FilterSheetFrame } from "../search/FilterSheet";
import { SearchBar } from "../search/SearchBar";
import { isJoined, matchRowProps } from "./matchFormat";
import {
  Banner,
  Button,
  EmptyState,
  ErrorState,
  FilterChip,
  ListRow,
  LoadingState,
  MatchRow,
  RowGroup,
  Screen,
  SectionHeader,
  color,
  fill,
  space,
  useLargeText,
  useToast,
  type ChipOption,
} from "../theme";

type When = "today" | "tomorrow" | "week";
type Toggle = "open" | "mine";
const ALL = "all";
const WEEK_DAYS = 7;

/** Matches tab: a dense list of MatchRows for the chosen day and sport in my city, plus invitations. */
export function MatchesScreen({ now: fixedNow }: { now?: Date }) {
  const { locale, activities, city, push, onSessionExpired } = useApp();
  const copy = getCopy(locale);
  const t = copy.matchUi;
  const toast = useToast();
  const largeText = useLargeText();
  const [when, setWhen] = useState<When>("today");
  const [sport, setSport] = useState<string>(ALL);
  const [toggles, setToggles] = useState<Toggle[]>([]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [matches, setMatches] = useState<Match[] | null>(null);
  const [invitations, setInvitations] = useState<MatchInvitation[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyInvite, setBusyInvite] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const mine = toggles.includes("mine");
  const openOnly = toggles.includes("open");

  const load = useCallback(async () => {
    const now = fixedNow ?? new Date();
    const today = dayKey(now);
    const from = when === "tomorrow" ? atTime(addDays(today, 1), 0, 0) : now;
    const to =
      when === "today" ? atTime(addDays(today, 1), 4, 0) : when === "tomorrow" ? atTime(addDays(today, 2), 4, 0) : atTime(addDays(today, WEEK_DAYS), 0, 0);
    setError(null);
    const [list, invites] = await Promise.allSettled([
      listMatches({
        city: city && !mine ? CITY_SERVER_NAMES[city] : undefined,
        from: from.toISOString(),
        to: to.toISOString(),
        activitySlug: sport === ALL ? undefined : sport,
        query: submittedQuery,
        openOnly,
      }),
      listMatchInvitations(),
    ]);
    if (list.status === "fulfilled") {
      setMatches(list.value.filter((match) => (mine ? isJoined(match) || match.viewerStatus === "WAITLISTED" : true)));
    } else if (list.reason instanceof SessionExpiredError) {
      onSessionExpired();
    } else {
      setError(describeError(list.reason, copy, t.loadError).message);
    }
    if (invites.status === "fulfilled") setInvitations(invites.value.filter((item) => item.status === "PENDING"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city, fixedNow, locale, mine, onSessionExpired, openOnly, sport, submittedQuery, when]);

  useEffect(() => {
    setMatches(null);
    void load();
  }, [load]);

  async function respond(invitation: MatchInvitation, action: "accept" | "decline" | "cancel") {
    setBusyInvite(invitation.id);
    setActionError(null);
    try {
      if (action === "cancel") await cancelMatchInvitation(invitation.id);
      else await respondToMatchInvitation(invitation.id, action);
      if (action === "accept") toast.show(t.invitationAccepted);
      await load();
    } catch (reason) {
      if (reason instanceof SessionExpiredError) onSessionExpired();
      else setActionError(describeError(reason, copy, t.actionFailed).message);
    } finally {
      setBusyInvite(null);
    }
  }

  const sportOptions: ChipOption<string>[] = [
    { value: ALL, label: t.allSports },
    ...activities.map((activity) => ({ value: activity.slug, label: activity.name })),
  ];
  const now = fixedNow ?? new Date();
  const whenOptions: { value: When; label: string }[] = [
    { value: "today", label: copy.ui.today },
    { value: "tomorrow", label: copy.ui.tomorrow },
    { value: "week", label: t.thisWeek },
  ];

  // Today is the starting point, so it is not counted as a filter.
  const sportName = sport === ALL ? "" : (sportOptions.find((option) => option.value === sport)?.label ?? sport);
  const appliedChips = [
    when !== "today" ? { key: "when", label: whenOptions.find((option) => option.value === when)?.label ?? "", reset: () => setWhen("today") } : null,
    sport !== ALL ? { key: "sport", label: sportName, reset: () => setSport(ALL) } : null,
    openOnly ? { key: "open", label: t.openOnly, reset: () => setToggles((current) => current.filter((item) => item !== "open")) } : null,
    mine ? { key: "mine", label: t.mine, reset: () => setToggles((current) => current.filter((item) => item !== "mine")) } : null,
  ]
    .filter((chip): chip is { key: string; label: string; reset: () => void } => chip !== null)
    .map((chip) => ({ key: chip.key, label: chip.label, removeLabel: fill(copy.search.removeFilter, { filter: chip.label }), onRemove: chip.reset }));
  const toggleOptions: { value: Toggle; label: string }[] = [
    { value: "open", label: t.openOnly },
    { value: "mine", label: t.mine },
  ];

  return (
    <Screen
      header={{ title: copy.ui.tabMatches, rightAction: { kind: "text", label: t.create, onPress: () => push({ name: "matchCreate" }) } }}
      refreshControl={
        <RefreshControl
          tintColor={color.text}
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await load();
            setRefreshing(false);
          }}
        />
      }
      testID="matches-screen"
    >
      <View style={styles.sections}>
        {actionError ? <Banner tone="error" locale={locale} message={actionError} onDismiss={() => setActionError(null)} /> : null}

        {invitations.length > 0 ? (
          <View style={styles.stack}>
            <SectionHeader title={t.invitationsTitle} />
            <RowGroup>
              {invitations.map((invitation) => {
                const actions = invitation.incoming ? (
                  <View style={styles.inviteActions}>
                    <Button size="sm" variant="secondary" fullWidth={false} label={t.accept} accessibilityLabel={`${t.accept}, ${invitation.matchTitle}`} loading={busyInvite === invitation.id} onPress={() => void respond(invitation, "accept")} />
                    <Button size="sm" variant="tertiary" fullWidth={false} label={t.decline} accessibilityLabel={`${t.decline}, ${invitation.matchTitle}`} onPress={() => void respond(invitation, "decline")} />
                  </View>
                ) : (
                  <Button size="sm" variant="tertiary" fullWidth={false} label={t.cancelInvite} accessibilityLabel={`${t.cancelInvite}, ${invitation.matchTitle}`} onPress={() => void respond(invitation, "cancel")} />
                );
                return (
                  <ListRow
                    key={invitation.id}
                    testID={`invitation-${invitation.id}`}
                    title={
                      invitation.incoming
                        ? fill(t.invitationFrom, { name: invitation.inviterUsername, title: invitation.matchTitle })
                        : fill(t.invitationTo, { name: invitation.inviteeUsername, title: invitation.matchTitle })
                    }
                    onPress={() => push({ name: "matchDetail", matchId: invitation.matchId })}
                    // Large text: the buttons go under the full title instead of squeezing it into a cut-off line.
                    trailing={largeText ? undefined : actions}
                    below={largeText ? actions : undefined}
                  />
                );
              })}
            </RowGroup>
          </View>
        ) : null}

        <View style={styles.stack}>
          <SearchBar
            testID="matches-search"
            value={query}
            onChangeText={(value) => {
              setQuery(value);
              if (value === "") setSubmittedQuery("");
            }}
            placeholder={t.searchPlaceholder}
            label={t.searchLabel}
            clearLabel={t.searchClear}
            filterLabel={t.filtersOpen}
            filterActiveLabel={(n) => fill(t.filtersOpenCount, { n })}
            onSubmitEditing={() => setSubmittedQuery(query.trim())}
            onBlur={() => setSubmittedQuery(query.trim())}
            activeCount={appliedChips.length}
            onOpenFilters={() => setSheetOpen(true)}
          />
          <AppliedChips chips={appliedChips} testID="matches-applied" />
        </View>

        {city && !mine ? <SectionHeader title={cityName(locale, city)} /> : null}

        {error ? (
          <ErrorState locale={locale} message={error} onRetry={() => void load()} />
        ) : matches === null ? (
          <LoadingState locale={locale} variant="match" rows={4} />
        ) : matches.length === 0 ? (
          <EmptyState
            title={t.emptyTitle}
            body={t.emptyBody}
            action={{ label: copy.home.createMatch, onPress: () => push({ name: "matchCreate" }) }}
            secondaryAction={
              sport !== ALL || toggles.length > 0 || submittedQuery || when !== "today"
                ? {
                    label: copy.ui.clearFilters,
                    onPress: () => {
                      setWhen("today");
                      setSport(ALL);
                      setToggles([]);
                      setQuery("");
                      setSubmittedQuery("");
                    },
                  }
                : undefined
            }
            testID="matches-empty"
          />
        ) : (
          <RowGroup>
            {matches.map((match) => (
              <MatchRow
                key={match.id}
                {...matchRowProps(locale, activities, match, now)}
                onPress={() => push({ name: "matchDetail", matchId: match.id })}
                testID={`match-row-${match.id}`}
              />
            ))}
          </RowGroup>
        )}
      </View>
      <FilterSheetFrame
        visible={sheetOpen}
        title={t.filtersTitle}
        resetLabel={t.filtersReset}
        applyLabel={t.filtersApply}
        onReset={() => {
          setWhen("today");
          setSport(ALL);
          setToggles([]);
        }}
        onClose={() => setSheetOpen(false)}
        testID="matches-filters"
      >
        <FilterGroup label={t.whenLabel}>
          {whenOptions.map((option) => (
            <FilterChip key={option.value} label={option.label} selected={when === option.value} onPress={() => setWhen(option.value)} testID={`matches-when-${option.value}`} />
          ))}
        </FilterGroup>
        <FilterGroup label={t.filterSports}>
          {sportOptions.map((option) => (
            <FilterChip
              key={option.value}
              label={option.label}
              selected={sport === option.value}
              onPress={() => setSport(option.value === sport ? ALL : option.value)}
              testID={`matches-sport-${option.value}`}
            />
          ))}
        </FilterGroup>
        <View style={styles.toggles}>
          {toggleOptions.map((option) => (
            <FilterChip
              key={option.value}
              role="checkbox"
              label={option.label}
              selected={toggles.includes(option.value)}
              onPress={() => setToggles((current) => (current.includes(option.value) ? current.filter((item) => item !== option.value) : [...current, option.value]))}
              testID={`matches-toggle-${option.value}`}
            />
          ))}
        </View>
      </FilterSheetFrame>
    </Screen>
  );
}

const styles = StyleSheet.create({
  sections: { gap: space[6], paddingTop: space[2] },
  stack: { gap: space[3] },
  toggles: { flexDirection: "row", flexWrap: "wrap", gap: space[2] },
  inviteActions: { flexDirection: "row", flexWrap: "wrap", gap: space[1] },
});
