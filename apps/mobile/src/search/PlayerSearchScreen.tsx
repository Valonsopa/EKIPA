import { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import type { Activity, SearchResult } from "../api";
import { searchDiscoveries, sendFriendRequest, SessionExpiredError } from "../api";

type Props = {
  locale: Locale;
  activities: Activity[];
  onClose: () => void;
  onSessionExpired: () => void;
  onOpenMatches: (query: string) => void;
};

export function PlayerSearchScreen({
  locale,
  activities,
  onClose,
  onSessionExpired,
  onOpenMatches,
}: Props) {
  const copy = getCopy(locale);
  const [query, setQuery] = useState("");
  const [activitySlug, setActivitySlug] = useState<string | undefined>();
  const [city, setCity] = useState("");
  const [availabilityMode, setAvailabilityMode] =
    useState<Exclude<SearchResult["mode"], null> | undefined>();
  const [resultType, setResultType] = useState<SearchResult["type"] | undefined>();
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [requestingUserId, setRequestingUserId] = useState<string | null>(null);

  async function submitSearch() {
    const trimmedQuery = query.trim();
    if (trimmedQuery.length < 2) {
      setError(copy.searchTooShort);
      setResults(null);
      return;
    }

    setBusy(true);
    setError("");
    try {
      setResults(await searchDiscoveries(
        trimmedQuery, locale, resultType, activitySlug, city, availabilityMode,
      ));
    } catch (reason) {
      if (reason instanceof SessionExpiredError) {
        onSessionExpired();
        return;
      }
      setResults(null);
      setError(copy.searchError);
    } finally {
      setBusy(false);
    }
  }

  async function addFriend(userId: string) {
    setRequestingUserId(userId);
    setError("");
    setNotice("");
    try {
      await sendFriendRequest(userId);
      setNotice(copy.friendRequestSent);
    } catch (reason) {
      if (reason instanceof SessionExpiredError) {
        onSessionExpired();
        return;
      }
      setError(copy.friendRequestError);
    } finally {
      setRequestingUserId(null);
    }
  }

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.top}>
          <Text style={styles.wordmark}>EKIPA</Text>
          <Pressable accessibilityRole="button" onPress={onClose}>
            <Text style={styles.close}>{copy.close}</Text>
          </Pressable>
        </View>
        <Text style={styles.title}>{copy.searchTitle}</Text>
        <Text style={styles.description}>{copy.searchDescription}</Text>
        <TextInput
          accessibilityLabel={copy.playerSearchPlaceholder}
          autoCapitalize="none"
          onChangeText={setQuery}
          onSubmitEditing={() => void submitSearch()}
          placeholder={copy.searchPlaceholder}
          placeholderTextColor="#72796b"
          returnKeyType="search"
          style={styles.input}
          value={query}
        />
        <TextInput
          accessibilityLabel={copy.searchCity}
          autoCapitalize="words"
          onChangeText={setCity}
          onSubmitEditing={() => void submitSearch()}
          placeholder={copy.searchCity}
          placeholderTextColor="#72796b"
          returnKeyType="search"
          style={styles.input}
          value={city}
        />
        <Text style={styles.filterLabel}>{copy.searchAvailabilityModes}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
          <FilterChip
            label={copy.searchAll}
            selected={!availabilityMode}
            onPress={() => setAvailabilityMode(undefined)}
          />
          <FilterChip
            label={copy.availabilityLfg}
            selected={availabilityMode === "PLAYER_LFG"}
            onPress={() => setAvailabilityMode("PLAYER_LFG")}
          />
          <FilterChip
            label={copy.availabilityLtp}
            selected={availabilityMode === "INDIVIDUAL_LTP"}
            onPress={() => setAvailabilityMode("INDIVIDUAL_LTP")}
          />
        </ScrollView>
        <Text style={styles.filterLabel}>{copy.searchTypes}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
          <FilterChip label={copy.searchAll} selected={!resultType} onPress={() => setResultType(undefined)} />
          <FilterChip
            label={copy.searchActivities}
            selected={resultType === "ACTIVITY"}
            onPress={() => setResultType("ACTIVITY")}
          />
          <FilterChip
            label={copy.searchPlayersTab}
            selected={resultType === "PLAYER"}
            onPress={() => setResultType("PLAYER")}
          />
          <FilterChip
            label={copy.searchAvailability}
            selected={resultType === "AVAILABILITY"}
            onPress={() => setResultType("AVAILABILITY")}
          />
          <FilterChip
            label={copy.searchMatches}
            selected={resultType === "MATCH"}
            onPress={() => setResultType("MATCH")}
          />
          <FilterChip
            label={copy.searchTeams}
            selected={resultType === "TEAM"}
            onPress={() => setResultType("TEAM")}
          />
        </ScrollView>
        <Text style={styles.filterLabel}>{copy.filterByActivity}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
          <FilterChip
            label={copy.allActivities}
            selected={!activitySlug}
            onPress={() => setActivitySlug(undefined)}
          />
          {activities.map((activity) => (
            <FilterChip
              key={activity.slug}
              label={activity.name}
              selected={activitySlug === activity.slug}
              onPress={() => setActivitySlug(activity.slug)}
            />
          ))}
        </ScrollView>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: busy || query.trim().length < 2 }}
          disabled={busy || query.trim().length < 2}
          onPress={() => void submitSearch()}
          style={[styles.submit, (busy || query.trim().length < 2) && styles.disabled]}
        >
          {busy ? (
            <ActivityIndicator color="#151a10" />
          ) : (
            <Text style={styles.submitText}>{copy.searchButton}</Text>
          )}
        </Pressable>
        {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
        {notice ? <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text> : null}
        {results ? (
          results.length === 0 ? (
            <Text style={styles.empty}>{copy.noSearchResults}</Text>
          ) : (
            <View style={styles.results}>
              {results.map((result) => {
                const activityName = result.activitySlug
                  ? activities.find((item) => item.slug === result.activitySlug)?.name ?? result.activitySlug
                  : null;
                return (
                  <View key={`${result.type}-${result.id}`} style={styles.playerCard}>
                    <Text style={styles.resultType}>
                      {result.type === "ACTIVITY"
                        ? copy.searchActivities
                        : result.type === "PLAYER"
                          ? copy.searchPlayersTab
                          : result.type === "AVAILABILITY"
                            ? copy.searchAvailability
                            : result.type === "MATCH"
                              ? copy.searchMatches
                              : copy.searchTeams}
                    </Text>
                    <Text style={styles.displayName}>{result.title}</Text>
                    {result.username ? <Text style={styles.username}>@{result.username}</Text> : null}
                    {result.type === "AVAILABILITY" ? (
                      <Text style={styles.activities}>
                        {activityName} · {result.mode === "PLAYER_LFG" ? copy.availabilityLfg : copy.availabilityLtp}
                      </Text>
                    ) : result.subtitle ? (
                      <Text style={styles.details}>{result.subtitle}</Text>
                    ) : null}
                    {result.city ? <Text style={styles.details}>{result.city}</Text> : null}
                    {result.type === "AVAILABILITY" && result.availableFrom && result.availableUntil ? (
                      <Text style={styles.details}>
                        {copy.availabilityWindow}: {new Date(result.availableFrom)
                          .toLocaleString(locale, { timeZone: "Europe/Skopje" })}
                        {" – "}
                        {new Date(result.availableUntil).toLocaleString(locale, { timeZone: "Europe/Skopje" })}
                        {" (Europe/Skopje)"}
                      </Text>
                    ) : null}
                    {result.type === "AVAILABILITY" && result.platform ? (
                      <Text style={styles.details}>{copy.availabilityPlatform}: {result.platform}</Text>
                    ) : null}
                    {result.type === "MATCH" && result.matchStartAt ? (
                      <Text style={styles.details}>
                        {new Date(result.matchStartAt).toLocaleString(locale, {
                          timeZone: "Europe/Skopje",
                          year: "numeric",
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}{" "}
                        (Europe/Skopje) · {result.participantCount}/{result.maxPlayers} ·{" "}
                        {result.availableSpots} {copy.matchSpots}
                      </Text>
                    ) : null}
                    {result.bio ? <Text style={styles.details}>{result.bio}</Text> : null}
                    {result.message ? <Text style={styles.details}>{result.message}</Text> : null}
                    {result.activitySlugs.length ? (
                      <Text style={styles.activities}>
                        {result.activitySlugs
                          .map((slug) => activities.find((item) => item.slug === slug)?.name ?? slug)
                          .join(" · ")}
                      </Text>
                    ) : null}
                    {result.type === "PLAYER" ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ disabled: requestingUserId === result.id }}
                        disabled={requestingUserId === result.id}
                        onPress={() => void addFriend(result.id)}
                        style={[styles.friendButton, requestingUserId === result.id && styles.disabled]}
                      >
                        <Text style={styles.friendButtonText}>
                          {requestingUserId === result.id ? copy.loading : copy.addFriend}
                        </Text>
                      </Pressable>
                    ) : null}
                    {result.type === "MATCH" ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => onOpenMatches(result.title)}
                        style={styles.friendButton}
                      >
                        <Text style={styles.friendButtonText}>{copy.openMatches}</Text>
                      </Pressable>
                    ) : null}
                  </View>
                );
              })}
            </View>
          )
        ) : null}
      </ScrollView>
    </View>
  );
}

function FilterChip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.filterChip, selected && styles.filterChipSelected]}
    >
      <Text style={[styles.filterText, selected && styles.filterTextSelected]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#11140f" },
  content: { padding: 22, paddingTop: 58, paddingBottom: 36 },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  wordmark: { color: "#f4f6ed", fontSize: 20, fontWeight: "900", letterSpacing: 3 },
  close: { color: "#c7f36b", fontSize: 14, fontWeight: "700" },
  title: { color: "#f4f6ed", fontSize: 30, fontWeight: "800", marginTop: 40 },
  description: { color: "#aeb4a3", fontSize: 14, lineHeight: 21, marginTop: 10, marginBottom: 18 },
  input: {
    backgroundColor: "#1d211a",
    borderColor: "#343a2f",
    borderWidth: 1,
    borderRadius: 13,
    color: "#f4f6ed",
    fontSize: 15,
    paddingHorizontal: 15,
    paddingVertical: 14,
  },
  filterLabel: { color: "#aeb4a3", fontSize: 12, fontWeight: "700", marginTop: 18 },
  filters: { gap: 8, paddingVertical: 11 },
  filterChip: { borderWidth: 1, borderColor: "#41483a", borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
  filterChipSelected: { backgroundColor: "#c7f36b", borderColor: "#c7f36b" },
  filterText: { color: "#c1c7b8", fontSize: 12, fontWeight: "700" },
  filterTextSelected: { color: "#151a10" },
  submit: { backgroundColor: "#c7f36b", alignItems: "center", borderRadius: 13, paddingVertical: 14, marginTop: 6 },
  disabled: { opacity: 0.55 },
  submitText: { color: "#151a10", fontSize: 15, fontWeight: "800" },
  error: { color: "#ff9d8e", fontSize: 13, lineHeight: 19, marginTop: 15 },
  notice: { color: "#c7f36b", fontSize: 13, lineHeight: 19, marginTop: 15 },
  empty: { color: "#aeb4a3", fontSize: 14, marginTop: 24, textAlign: "center" },
  results: { gap: 12, marginTop: 22 },
  playerCard: { backgroundColor: "#1d211a", borderColor: "#2b3125", borderWidth: 1, borderRadius: 16, padding: 16 },
  displayName: { color: "#f4f6ed", fontSize: 17, fontWeight: "800" },
  resultType: { color: "#c7f36b", fontSize: 10, fontWeight: "800", letterSpacing: 1, marginBottom: 7 },
  username: { color: "#c7f36b", fontSize: 13, marginTop: 3 },
  details: { color: "#aeb4a3", fontSize: 13, lineHeight: 19, marginTop: 8 },
  activities: { color: "#d0d5c7", fontSize: 12, marginTop: 10 },
  friendButton: { alignSelf: "flex-start", backgroundColor: "#2d3820", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, marginTop: 12 },
  friendButtonText: { color: "#c7f36b", fontSize: 12, fontWeight: "800" },
});
