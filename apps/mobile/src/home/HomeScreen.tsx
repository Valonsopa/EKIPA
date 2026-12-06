import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { getCopy } from "@ekipa/i18n";
import { listMatches, SessionExpiredError, type Match } from "../api";
import { activityName, useApp } from "../app/AppContext";
import { describeError } from "../i18n/errorMessages";
import { cityName, CITY_SERVER_NAMES } from "../lib/cities";
import { ReadyToPlayToggle } from "./ReadyToPlayToggle";
import { dayLabel, formatTime, tonightRange } from "../lib/time";
import { isJoined, matchPlace, matchRowProps, openDirections, shareMatch } from "../matches/matchFormat";
import {
  AppText,
  Banner,
  Button,
  ChipRow,
  EmptyState,
  ErrorState,
  Icon,
  ListRow,
  LoadingState,
  MatchRow,
  RowGroup,
  Screen,
  SectionHeader,
  SportPhoto,
  color,
  elevation,
  gradient,
  fill,
  plural,
  iconSize,
  radius,
  space,
  textColor,
  type ChipOption,
  type IconName,
} from "../theme";

const TONIGHT_LIMIT = 5;
const WEEK_LIMIT = 3;
const WEEK_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
/** A match that started up to this long ago is still "next" (it is live). */
const LIVE_LOOKBACK_MS = 3 * 60 * 60 * 1000;
const MAX_QUICK_SPORTS = 2;
const QUICK_FORMAT = "5v5";

type Section<T> = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; items: T };

type HomeData = { upcoming: Section<Match[]>; day: Section<Match[]>; week: Section<Match[]> };

type QuickFilter = "all" | `sport:${string}` | `format:${string}`;

/**
 * Home (spec 12): "What can I play, and when?" Next match, tonight in my city, this week, then shortcuts. No
 * slogan, no hero. Each section loads and fails on its own.
 */
export function HomeScreen({ onChooseCity, now: fixedNow }: { onChooseCity: () => void; now?: Date }) {
  const { locale, activities, me, city, push, goTab, onSessionExpired } = useApp();
  const copy = getCopy(locale);
  const t = copy.home;
  const [day, setDay] = useState<"tonight" | "tomorrow">("tonight");
  const [quick, setQuick] = useState<QuickFilter>("all");
  const [refreshing, setRefreshing] = useState(false);
  const [data, setData] = useState<HomeData>({
    upcoming: { status: "loading" },
    day: { status: "loading" },
    week: { status: "loading" },
  });

  const load = useCallback(async () => {
    const now = fixedNow ?? new Date();
    const tonight = tonightRange(now);
    const dayRange =
      day === "tonight" ? tonight : { from: tonight.to, to: new Date(tonight.to.getTime() + DAY_MS) };
    const weekEnd = new Date(now.getTime() + WEEK_DAYS * DAY_MS);
    const cityFilter = city ? CITY_SERVER_NAMES[city] : undefined;
    const [upcoming, dayMatches, week] = await Promise.allSettled([
      listMatches({ from: new Date(now.getTime() - LIVE_LOOKBACK_MS).toISOString(), to: weekEnd.toISOString() }),
      cityFilter
        ? listMatches({ city: cityFilter, from: dayRange.from.toISOString(), to: dayRange.to.toISOString(), openOnly: true })
        : Promise.resolve([] as Match[]),
      cityFilter
        ? listMatches({ city: cityFilter, from: tonight.to.toISOString(), to: weekEnd.toISOString(), openOnly: true })
        : Promise.resolve([] as Match[]),
    ]);
    const toSection = (result: PromiseSettledResult<Match[]>): Section<Match[]> => {
      if (result.status === "fulfilled") return { status: "ready", items: result.value };
      if (result.reason instanceof SessionExpiredError) onSessionExpired();
      return { status: "error", message: describeError(result.reason, copy, t.loadError).message };
    };
    setData({ upcoming: toSection(upcoming), day: toSection(dayMatches), week: toSection(week) });
    // copy only changes with locale, which also re-runs this effect through `t`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city, day, fixedNow, locale, onSessionExpired]);

  useEffect(() => {
    setData((current) => ({ ...current, day: { status: "loading" } }));
    void load();
  }, [load]);

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  const now = fixedNow ?? new Date();
  const myMatches =
    data.upcoming.status === "ready"
      ? data.upcoming.items
          .filter((match) => isJoined(match) && match.status !== "CANCELLED" && Date.parse(match.endAt) > now.getTime())
          .sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt))
      : [];
  const next = myMatches[0];

  const dayItems = useMemo(() => {
    if (data.day.status !== "ready") return [];
    return data.day.items
      .filter((match) => match.status !== "CANCELLED" && match.availableSpots > 0)
      .sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt));
  }, [data.day]);
  const filteredDay = dayItems.filter((match) => {
    if (quick === "all") return true;
    if (quick.startsWith("sport:")) return match.activitySlug === quick.slice("sport:".length);
    return match.format === quick.slice("format:".length);
  });

  const quickOptions: ChipOption<QuickFilter>[] = [
    { value: "all", label: t.quickAll },
    ...(me?.activitySlugs ?? [])
      .slice(0, MAX_QUICK_SPORTS)
      .map((slug) => ({ value: `sport:${slug}` as QuickFilter, label: activityName(activities, slug) })),
    { value: `format:${QUICK_FORMAT}`, label: QUICK_FORMAT },
  ];

  const weekItems =
    data.week.status === "ready"
      ? data.week.items
          .filter((match) => match.status !== "CANCELLED" && match.availableSpots > 0)
          .sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt))
          .slice(0, WEEK_LIMIT)
      : [];

  // No city yet: the heading is the neutral tab name and the section just says "Tonight", never "Tonight in Choose city".
  const cityLabel = city ? cityName(locale, city) : "";
  const headerTitle = city ? cityLabel : copy.ui.tabHome;
  const sectionTitle = city ? fill(day === "tonight" ? t.tonightIn : t.tomorrowIn, { city: cityLabel }) : day === "tonight" ? t.tonight : t.tomorrow;
  // Both lists failing for the same reason (API unreachable) is one problem: show one error with one retry.
  const bothFailed = data.day.status === "error" && data.week.status === "error";
  const filterActive = quick !== "all";
  const openMatch = (match: Match) => push({ name: "matchDetail", matchId: match.id });

  return (
    <Screen
      header={{
        title: headerTitle,
        onTitlePress: { onPress: onChooseCity, accessibilityLabel: city ? fill(copy.cities.switchLabel, { city: cityLabel }) : copy.cities.chooseTitle },
        rightAction: { kind: "text", label: t.create, onPress: () => push({ name: "matchCreate" }) },
      }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={color.text} />}
      testID="home-screen"
    >
      <View style={styles.sections}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.searchLabel}
          accessibilityHint={t.searchHint}
          onPress={() => push({ name: "search", autoFocus: true })}
          style={({ pressed }) => [styles.searchPill, pressed ? styles.searchPillPressed : null]}
          testID="home-search"
        >
          <Icon name="search" size={iconSize.button} color={textColor.textSecondary} />
          <AppText variant="bodyLarge" color="textTertiary" numberOfLines={1} style={styles.searchText}>
            {t.searchPlaceholder}
          </AppText>
        </Pressable>
        {me && !me.emailVerified ? <Banner tone="warning" locale={locale} message={t.verifyEmail} /> : null}

        {me ? <ReadyToPlayToggle /> : null}

        {next ? (
          <NextMatchTicket
            match={next}
            more={myMatches.length - 1}
            onOpen={() => openMatch(next)}
            onMore={() => goTab("matches")}
          />
        ) : null}

        <View style={styles.section}>
          <SectionHeader
            compact
            title={sectionTitle}
            action={
              city && data.day.status === "ready" && filteredDay.length > 0
                ? { label: fill(t.allCount, { n: filteredDay.length }), onPress: () => goTab("matches") }
                : undefined
            }
            testID="home-day-header"
          />
          {!city ? (
            <EmptyState title={t.noCityTitle} body={t.noCityBody} icon="place" action={{ label: copy.cities.chooseTitle, onPress: onChooseCity }} />
          ) : data.day.status === "loading" ? (
            <LoadingState locale={locale} variant="match" rows={3} />
          ) : data.day.status === "error" ? (
            <ErrorState locale={locale} message={data.day.message} onRetry={() => void load()} />
          ) : dayItems.length === 0 ? (
            <EmptyState
              title={fill(day === "tonight" ? t.emptyTitle : t.emptyTomorrowTitle, { city: cityLabel })}
              body={day === "tonight" ? t.emptyBody : t.emptyTomorrowBody}
              action={{ label: t.createMatch, onPress: () => push({ name: "matchCreate" }) }}
              secondaryAction={
                day === "tonight"
                  ? { label: t.seeTomorrow, onPress: () => setDay("tomorrow") }
                  : { label: t.seeTonight, onPress: () => setDay("tonight") }
              }
              testID="home-empty"
            />
          ) : (
            <>
              <ChipRow
                options={quickOptions}
                selected={quick}
                onToggle={(value) => setQuick(value === quick ? "all" : value)}
                accessibilityLabel={t.quickFilters}
                locale={locale}
                mode="scroll"
                testID="home-quick-filters"
              />
              {filteredDay.length === 0 ? (
                <EmptyState
                  title={t.filterEmptyTitle}
                  body={t.filterEmptyBody}
                  action={{ label: t.clearFilter, onPress: () => setQuick("all") }}
                  testID="home-filter-empty"
                />
              ) : (
                <RowGroup>
                  {filteredDay.slice(0, TONIGHT_LIMIT).map((match) => (
                    <MatchRow
                      key={match.id}
                      {...matchRowProps(locale, activities, match, now)}
                      onPress={() => openMatch(match)}
                      testID={`home-match-${match.id}`}
                    />
                  ))}
                </RowGroup>
              )}
              {day === "tomorrow" ? (
                <Button variant="tertiary" fullWidth={false} label={t.seeTonight} onPress={() => setDay("tonight")} />
              ) : null}
            </>
          )}
        </View>

        {city && !bothFailed ? (
          <View style={styles.section}>
            <SectionHeader compact title={t.thisWeek} action={{ label: t.seeAll, onPress: () => goTab("matches") }} />
            {data.week.status === "loading" ? (
              <LoadingState locale={locale} variant="match" rows={2} />
            ) : data.week.status === "error" ? (
              <ErrorState locale={locale} message={data.week.message} onRetry={() => void load()} />
            ) : weekItems.length === 0 ? (
              <AppText color="textSecondary">{t.noMoreThisWeek}</AppText>
            ) : (
              <RowGroup>
                {weekItems.map((match) => (
                  <MatchRow
                    key={match.id}
                    {...matchRowProps(locale, activities, match, now)}
                    onPress={() => openMatch(match)}
                    testID={`home-week-${match.id}`}
                  />
                ))}
              </RowGroup>
            )}
          </View>
        ) : null}

        <View style={styles.section}>
          <SectionHeader compact title={t.shortcuts} />
          <RowGroup>
            <Shortcut icon="create" label={t.createMatch} onPress={() => push({ name: "matchCreate" })} />
            <Shortcut icon="venue" label={city ? fill(t.venuesIn, { city: cityLabel }) : t.venues} onPress={() => push({ name: "venues" })} />
            <Shortcut icon="teams" label={t.myTeam} onPress={() => goTab("teams")} />
            <Shortcut icon="tournament" label={t.tournaments} onPress={() => push({ name: "tournaments" })} />
            <Shortcut icon="people" label={t.squads} onPress={() => push({ name: "squads" })} />
            <Shortcut icon="search" label={t.lookingToPlay} onPress={() => push({ name: "lookingToPlay" })} />
          </RowGroup>
        </View>
      </View>
    </Screen>
  );
}

function Shortcut({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <ListRow
      singleLine
      title={label}
      leading={<Icon name={icon} size={iconSize.header} color={textColor.text} />}
      onPress={onPress}
    />
  );
}

/** The only tinted block on Home: day and time, place, sport/format/fill and two small actions. */
function NextMatchTicket({ match, more, onOpen, onMore }: { match: Match; more: number; onOpen: () => void; onMore: () => void }) {
  const { locale, activities } = useApp();
  const copy = getCopy(locale);
  const t = copy.home;
  const place = matchPlace(locale, match);
  const sport = activityName(activities, match.activitySlug);
  const detail = fill(match.format ? t.ticketDetail : t.ticketDetailNoFormat, {
    sport,
    format: match.format ?? "",
    taken: match.participantCount,
    capacity: match.maxPlayers,
  });
  const when = `${dayLabel(locale, match.startAt)} ${formatTime(locale, match.startAt)}`;
  return (
    <View style={styles.section}>
      <SectionHeader compact title={t.nextMatch} action={more > 0 ? { label: plural(locale, more, { one: t.moreUpcomingOne, other: t.moreUpcomingOther }), onPress: onMore } : undefined} />
      <LinearGradient colors={gradient.glass} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.ticket} testID="home-next-match">
        <SportPhoto slug={match.activitySlug} testID="home-next-match-photo" />
        <View style={styles.ticketTop}>
          <AppText variant="time">{when}</AppText>
          <View style={styles.ticketActions}>
            {place ? (
              <Button variant="secondary" size="sm" fullWidth={false} icon="place" label={t.directions} onPress={() => void openDirections(locale, match)} />
            ) : null}
            <Button variant="secondary" size="sm" fullWidth={false} icon="share" label={t.share} onPress={() => void shareMatch(locale, activities, match)} />
          </View>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={[when, match.title, place, detail].filter(Boolean).join(", ")} onPress={onOpen} style={({ pressed }) => [styles.ticketBody, pressed ? styles.ticketPressed : null]}>
          <AppText variant="rowTitle">{match.title}</AppText>
          <AppText variant="caption" color="textSecondary">
            {[place, detail].filter(Boolean).join(" · ")}
          </AppText>
        </Pressable>
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  searchPill: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: space[2],
    paddingHorizontal: space[4],
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: color.borderStrong,
    backgroundColor: color.surface,
  },
  searchPillPressed: { opacity: 0.8 },
  searchText: { flex: 1 },
  // Dense on purpose (spec rule 4): on a 375 x 667 phone the ticket and three games tonight fit without scrolling.
  sections: { gap: space[4] },
  section: { gap: space[2] },
  ticket: { overflow: "hidden", borderRadius: radius.md, borderWidth: 1, borderColor: gradient.glassEdge, paddingVertical: space[3], paddingHorizontal: space[3], gap: space[2] },
  ticketTop: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", columnGap: space[2] },
  ticketBody: { gap: 2, borderRadius: radius.sm },
  ticketPressed: { opacity: 0.8 },
  ticketActions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space[2] },
});
