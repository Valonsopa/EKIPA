import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import type { Activity, Match, MatchInvitation, SocialUser } from "../api";
import {
  acceptWaitlistOffer,
  cancelMatchInvitation,
  cancelMatch,
  createMatch,
  declineWaitlistOffer,
  inviteToMatch,
  joinMatch,
  leaveMatch,
  listMatchInvitations,
  listMatches,
  respondToMatchInvitation,
  SessionExpiredError,
  submitCasualMatchResult,
  waitlistForMatch,
} from "../api";

type Props = {
  locale: Locale;
  activities: Activity[];
  selectedActivitySlugs: string[];
  friends: SocialUser[];
  initialQuery?: string;
  onClose: () => void;
  onSessionExpired: () => void;
};

const START_DELAYS = [1, 24] as const;
const PLAYER_CAPACITIES = [2, 5, 10] as const;
const MATCH_DURATION_MS = 90 * 60 * 1000;

export function MatchScreen({
  locale,
  activities,
  selectedActivitySlugs,
  friends,
  initialQuery,
  onClose,
  onSessionExpired,
}: Props) {
  const copy = getCopy(locale);
  const [activitySlug, setActivitySlug] = useState(selectedActivitySlugs[0] ?? "");
  const [filterActivitySlug, setFilterActivitySlug] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startDelay, setStartDelay] = useState<(typeof START_DELAYS)[number]>(1);
  const [maxPlayers, setMaxPlayers] = useState<(typeof PLAYER_CAPACITIES)[number]>(5);
  const [query, setQuery] = useState(initialQuery ?? "");
  const [matches, setMatches] = useState<Match[]>([]);
  const [invitations, setInvitations] = useState<MatchInvitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [busyMatchId, setBusyMatchId] = useState("");
  const [resultDrafts, setResultDrafts] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadMatches(searchQuery = query) {
    setLoading(true);
    setError("");
    try {
      setMatches(await listMatches(filterActivitySlug || undefined, searchQuery));
    } catch (reason) {
      if (reason instanceof SessionExpiredError) {
        onSessionExpired();
      } else {
        setError(copy.matchError);
      }
    } finally {
      setLoading(false);
    }
  }

  async function loadInvitations() {
    try {
      setInvitations(await listMatchInvitations());
    } catch (reason) {
      if (reason instanceof SessionExpiredError) {
        onSessionExpired();
      } else {
        setError(copy.matchError);
      }
    }
  }

  useEffect(() => {
    void loadMatches(initialQuery ?? "");
    void loadInvitations();
  }, []);

  function searchMatches() {
    const trimmedQuery = query.trim();
    if (trimmedQuery.length === 1 || trimmedQuery.length > 50) {
      setError(copy.searchTooShort);
      return;
    }
    void loadMatches(trimmedQuery);
  }

  async function publishMatch() {
    if (!activitySlug || title.trim().length < 3) {
      setError(copy.matchError);
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const startAt = new Date(Date.now() + startDelay * 60 * 60 * 1000);
      await createMatch({
        activitySlug,
        title: title.trim(),
        description: description.trim(),
        startAt: startAt.toISOString(),
        endAt: new Date(startAt.getTime() + MATCH_DURATION_MS).toISOString(),
        maxPlayers,
      });
      setTitle("");
      setDescription("");
      setQuery("");
      setNotice(copy.matchCreated);
      await loadMatches("");
    } catch (reason) {
      if (reason instanceof SessionExpiredError) {
        onSessionExpired();
      } else {
        setError(copy.matchError);
      }
    } finally {
      setBusy(false);
    }
  }

  async function runMatchAction(
    matchId: string,
    action: () => Promise<unknown>,
    successNotice: string = copy.matchUpdated,
  ) {
    setBusyMatchId(matchId);
    setError("");
    setNotice("");
    try {
      await action();
      setNotice(successNotice);
      await Promise.all([loadMatches(), loadInvitations()]);
    } catch (reason) {
      if (reason instanceof SessionExpiredError) {
        onSessionExpired();
      } else {
        setError(copy.matchError);
      }
    } finally {
      setBusyMatchId("");
    }
  }

  function confirmCancel(match: Match) {
    Alert.alert(copy.matchCancel, copy.matchCancelConfirmation, [
      { text: copy.cancel, style: "cancel" },
      {
        text: copy.matchCancel,
        style: "destructive",
        onPress: () => void runMatchAction(match.id, () => cancelMatch(match.id)),
      },
    ]);
  }

  const selectedActivities = activities.filter((activity) =>
    selectedActivitySlugs.includes(activity.slug),
  );

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.top}>
          <Text style={styles.wordmark}>EKIPA</Text>
          <Pressable accessibilityRole="button" onPress={onClose}>
            <Text style={styles.close}>{copy.close}</Text>
          </Pressable>
        </View>
        <Text style={styles.title}>{copy.matchesTitle}</Text>
        <Text style={styles.description}>{copy.matchesDescription}</Text>

        {invitations.length > 0 ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>{copy.matchInvitations}</Text>
            {invitations.map((invitation) => (
              <View key={invitation.id} style={styles.invitation}>
                <Text style={styles.matchTitle}>{invitation.matchTitle}</Text>
                <Text style={styles.details}>
                  {invitation.incoming
                    ? copy.matchInvitationFrom.replace("{name}", invitation.inviterUsername)
                    : copy.matchInvitationTo.replace("{name}", invitation.inviteeUsername)}
                </Text>
                {invitation.status === "PENDING" && invitation.incoming ? (
                  <>
                    <ActionButton
                      label={copy.matchAcceptInvitation}
                      busy={busyMatchId === invitation.matchId}
                      onPress={() => void runMatchAction(
                        invitation.matchId,
                        () => respondToMatchInvitation(invitation.id, "accept"),
                      )}
                    />
                    <ActionButton
                      label={copy.matchDeclineInvitation}
                      busy={busyMatchId === invitation.matchId}
                      onPress={() => void runMatchAction(
                        invitation.matchId,
                        () => respondToMatchInvitation(invitation.id, "decline"),
                      )}
                      destructive
                    />
                  </>
                ) : invitation.status === "PENDING" ? (
                  <ActionButton
                    label={copy.matchCancelInvitation}
                    busy={busyMatchId === invitation.matchId}
                    onPress={() => void runMatchAction(
                      invitation.matchId,
                      () => cancelMatchInvitation(invitation.id),
                    )}
                    destructive
                  />
                ) : (
                  <Text style={styles.notice}>{copy.matchInvitationAccepted}</Text>
                )}
              </View>
            ))}
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>{copy.createMatch}</Text>
          {selectedActivities.length === 0 ? (
            <Text style={styles.details}>{copy.noAvailableActivities}</Text>
          ) : (
            <>
              <Text style={styles.label}>{copy.filterByActivity}</Text>
              <View style={styles.chips}>
                {selectedActivities.map((activity) => (
                  <Chip
                    key={activity.slug}
                    label={activity.name}
                    selected={activitySlug === activity.slug}
                    onPress={() => setActivitySlug(activity.slug)}
                  />
                ))}
              </View>
              <TextInput
                accessibilityLabel={copy.matchTitle}
                maxLength={120}
                onChangeText={setTitle}
                placeholder={copy.matchTitle}
                placeholderTextColor="#72796b"
                style={styles.input}
                value={title}
              />
              <TextInput
                accessibilityLabel={copy.matchDescription}
                maxLength={500}
                multiline
                onChangeText={setDescription}
                placeholder={copy.matchDescription}
                placeholderTextColor="#72796b"
                style={[styles.input, styles.multiline]}
                value={description}
              />
              <Text style={styles.label}>{copy.matchStart}</Text>
              <View style={styles.chips}>
                {START_DELAYS.map((delay) => (
                  <Chip
                    key={delay}
                    label={delay === 1 ? copy.availabilityStartInHour : copy.availabilityStartIn24Hours}
                    selected={startDelay === delay}
                    onPress={() => setStartDelay(delay)}
                  />
                ))}
              </View>
              <Text style={styles.label}>{copy.matchCapacity}</Text>
              <View style={styles.chips}>
                {PLAYER_CAPACITIES.map((capacity) => (
                  <Chip
                    key={capacity}
                    label={String(capacity)}
                    selected={maxPlayers === capacity}
                    onPress={() => setMaxPlayers(capacity)}
                  />
                ))}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: busy || title.trim().length < 3 }}
                disabled={busy || title.trim().length < 3 || !activitySlug}
                onPress={() => void publishMatch()}
                style={[styles.primaryButton, (busy || title.trim().length < 3) && styles.disabled]}
              >
                {busy ? <ActivityIndicator color="#151a10" /> : (
                  <Text style={styles.primaryButtonText}>{copy.createMatch}</Text>
                )}
              </Pressable>
            </>
          )}
        </View>

        <View style={styles.listHeading}>
          <Text style={styles.sectionTitle}>{copy.matchList}</Text>
          <Pressable accessibilityRole="button" disabled={loading} onPress={() => void loadMatches()}>
            <Text style={styles.refresh}>{copy.retry}</Text>
          </Pressable>
        </View>
        <Text style={styles.label}>{copy.filterByActivity}</Text>
        <View style={styles.chips}>
          <Chip
            label={copy.allActivities}
            selected={!filterActivitySlug}
            onPress={() => setFilterActivitySlug("")}
          />
          {selectedActivities.map((activity) => (
            <Chip
              key={activity.slug}
              label={activity.name}
              selected={filterActivitySlug === activity.slug}
              onPress={() => setFilterActivitySlug(activity.slug)}
            />
          ))}
        </View>
        <TextInput
          accessibilityLabel={copy.matchSearch}
          autoCapitalize="none"
          maxLength={50}
          onChangeText={setQuery}
          onSubmitEditing={searchMatches}
          placeholder={copy.matchSearch}
          placeholderTextColor="#72796b"
          returnKeyType="search"
          style={styles.input}
          value={query}
        />
        <Pressable
          accessibilityRole="button"
          disabled={loading}
          onPress={searchMatches}
          style={[styles.secondaryButton, loading && styles.disabled]}
        >
          <Text style={styles.secondaryButtonText}>{copy.searchButton}</Text>
        </Pressable>

        {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
        {notice ? <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text> : null}
        {loading ? (
          <ActivityIndicator color="#c7f36b" style={styles.loader} />
        ) : matches.length === 0 ? (
          <Text style={styles.empty}>{copy.matchNoResults}</Text>
        ) : (
          <View style={styles.results}>
            {matches.map((match) => {
              const activityName = activities.find((item) => item.slug === match.activitySlug)?.name
                ?? match.activitySlug;
              const actionBusy = busyMatchId === match.id;
              const hasStarted = new Date(match.startAt).getTime() <= Date.now();
              const hasEnded = new Date(match.endAt).getTime() <= Date.now();
              return (
                <View key={match.id} style={styles.card}>
                  <View style={styles.matchHeader}>
                    <Text style={styles.matchStatus}>
                      {match.status === "OPEN"
                        ? copy.matchOpen
                        : match.status === "FULL" ? copy.matchFull : copy.matchCancelled}
                    </Text>
                    <Text style={styles.details}>
                      {match.participantCount}/{match.maxPlayers} · {match.availableSpots} {copy.matchSpots}
                    </Text>
                  </View>
                  <Text style={styles.matchTitle}>{match.title}</Text>
                  <Text style={styles.details}>{activityName} · @{match.ownerUsername}</Text>
                  <Text style={styles.details}>
                    {new Date(match.startAt).toLocaleString(locale, {
                      timeZone: "Europe/Skopje",
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}{" "}
                    (Europe/Skopje)
                  </Text>
                  {match.description ? <Text style={styles.details}>{match.description}</Text> : null}
                  {match.viewerStatus === "OWNER" && friends.length > 0 && !hasStarted ? (
                    <View style={styles.invitation}>
                      {friends
                        .filter((friend) => !invitations.some((invitation) =>
                          invitation.matchId === match.id
                            && invitation.inviteeUserId === friend.id
                            && (invitation.status === "PENDING" || invitation.status === "ACCEPTED")))
                        .map((friend) => (
                          <ActionButton
                            key={friend.id}
                            label={`${copy.matchInviteFriend}: ${friend.displayName}`}
                            busy={actionBusy}
                            onPress={() => void runMatchAction(
                              match.id,
                              () => inviteToMatch(match.id, friend.id),
                            )}
                          />
                        ))}
                    </View>
                  ) : null}
                  {match.resultText ? (
                    <Text style={styles.notice}>
                      {copy.matchResultLabel}: {match.resultText}
                    </Text>
                  ) : match.viewerStatus === "OWNER" && hasEnded && match.status !== "CANCELLED" ? (
                    <>
                      <TextInput
                        accessibilityLabel={copy.matchResultLabel}
                        maxLength={500}
                        multiline
                        onChangeText={(text) => setResultDrafts((drafts) => ({
                          ...drafts,
                          [match.id]: text,
                        }))}
                        placeholder={copy.matchResultPlaceholder}
                        placeholderTextColor="#72796b"
                        style={[styles.input, styles.multiline]}
                        value={resultDrafts[match.id] ?? ""}
                      />
                      <ActionButton
                        label={copy.matchSubmitResult}
                        busy={actionBusy}
                        disabled={!(resultDrafts[match.id] ?? "").trim()}
                        onPress={() => void runMatchAction(
                          match.id,
                          () => submitCasualMatchResult(match.id, resultDrafts[match.id] ?? ""),
                          copy.matchResultSubmitted,
                        )}
                      />
                    </>
                  ) : hasStarted && !hasEnded && match.status !== "CANCELLED" ? (
                    <Text style={styles.details}>{copy.matchInProgress}</Text>
                  ) : null}
                  {match.status !== "CANCELLED" && !hasStarted ? (
                    match.viewerStatus === "OWNER" ? (
                      <ActionButton
                        label={copy.matchCancel}
                        busy={actionBusy}
                        onPress={() => confirmCancel(match)}
                        destructive
                      />
                    ) : match.viewerStatus === "OFFERED" ? (
                      <>
                        <Text style={styles.details}>
                          {copy.matchOfferExpires}: {match.offerExpiresAt
                            ? new Date(match.offerExpiresAt).toLocaleString(locale, {
                                timeZone: "Europe/Skopje",
                                hour: "2-digit",
                                minute: "2-digit",
                              })
                            : ""}
                        </Text>
                        <ActionButton
                          label={copy.matchAcceptOffer}
                          busy={actionBusy}
                          onPress={() => void runMatchAction(
                            match.id,
                            () => acceptWaitlistOffer(match.id),
                          )}
                        />
                        <ActionButton
                          label={copy.matchDeclineOffer}
                          busy={actionBusy}
                          onPress={() => void runMatchAction(
                            match.id,
                            () => declineWaitlistOffer(match.id),
                          )}
                          destructive
                        />
                      </>
                    ) : match.viewerStatus === "PARTICIPANT" || match.viewerStatus === "WAITLISTED" ? (
                      <ActionButton
                        label={match.viewerStatus === "WAITLISTED" ? copy.matchLeaveWaitlist : copy.matchLeave}
                        busy={actionBusy}
                        onPress={() => void runMatchAction(match.id, () => leaveMatch(match.id))}
                      />
                    ) : match.availableSpots > 0 ? (
                      <ActionButton
                        label={copy.matchJoin}
                        busy={actionBusy}
                        onPress={() => void runMatchAction(match.id, () => joinMatch(match.id))}
                      />
                    ) : (
                      <ActionButton
                        label={copy.matchWaitlist}
                        busy={actionBusy}
                        onPress={() => void runMatchAction(match.id, () => waitlistForMatch(match.id))}
                      />
                    )
                  ) : null}
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function Chip({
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
      style={[styles.chip, selected && styles.chipSelected]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

function ActionButton({
  label,
  busy,
  disabled = false,
  onPress,
  destructive = false,
}: {
  label: string;
  busy: boolean;
  disabled?: boolean;
  onPress: () => void;
  destructive?: boolean;
}) {
  const isDisabled = busy || disabled;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled }}
      disabled={isDisabled}
      onPress={onPress}
      style={[styles.actionButton, destructive && styles.destructiveButton, isDisabled && styles.disabled]}
    >
      {busy ? <ActivityIndicator color="#c7f36b" /> : (
        <Text style={styles.actionButtonText}>{label}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#11140f" },
  content: { padding: 22, paddingTop: 58, paddingBottom: 36 },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  wordmark: { color: "#f4f6ed", fontSize: 20, fontWeight: "900", letterSpacing: 3 },
  close: { color: "#c7f36b", fontSize: 14, fontWeight: "700" },
  title: { color: "#f4f6ed", fontSize: 30, fontWeight: "800", marginTop: 34 },
  description: { color: "#aeb4a3", fontSize: 14, lineHeight: 21, marginTop: 9, marginBottom: 18 },
  sectionTitle: { color: "#f4f6ed", fontSize: 18, fontWeight: "800" },
  card: { backgroundColor: "#1d211a", borderColor: "#2b3125", borderWidth: 1, borderRadius: 16, padding: 16, marginTop: 12 },
  invitation: { gap: 8, marginTop: 8 },
  label: { color: "#aeb4a3", fontSize: 12, fontWeight: "700", marginTop: 14 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  chip: { borderWidth: 1, borderColor: "#41483a", borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
  chipSelected: { backgroundColor: "#c7f36b", borderColor: "#c7f36b" },
  chipText: { color: "#c1c7b8", fontSize: 12, fontWeight: "700" },
  chipTextSelected: { color: "#151a10" },
  input: { backgroundColor: "#171b14", borderColor: "#343a2f", borderWidth: 1, borderRadius: 12, color: "#f4f6ed", fontSize: 14, paddingHorizontal: 13, paddingVertical: 12, marginTop: 12 },
  multiline: { minHeight: 70, textAlignVertical: "top" },
  primaryButton: { backgroundColor: "#c7f36b", alignItems: "center", borderRadius: 12, paddingVertical: 13, marginTop: 18 },
  primaryButtonText: { color: "#151a10", fontSize: 14, fontWeight: "800" },
  secondaryButton: { backgroundColor: "#2d3820", alignItems: "center", borderRadius: 12, paddingVertical: 12, marginTop: 9 },
  secondaryButtonText: { color: "#c7f36b", fontSize: 13, fontWeight: "800" },
  disabled: { opacity: 0.55 },
  listHeading: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 28 },
  refresh: { color: "#c7f36b", fontSize: 12, fontWeight: "700" },
  loader: { marginTop: 24 },
  empty: { color: "#aeb4a3", fontSize: 14, marginTop: 24, textAlign: "center" },
  results: { marginTop: 12 },
  matchHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  matchStatus: { color: "#c7f36b", fontSize: 11, fontWeight: "800", textTransform: "uppercase" },
  matchTitle: { color: "#f4f6ed", fontSize: 17, fontWeight: "800", marginTop: 11 },
  details: { color: "#aeb4a3", fontSize: 13, lineHeight: 19, marginTop: 7 },
  actionButton: { alignSelf: "flex-start", backgroundColor: "#2d3820", borderRadius: 10, paddingHorizontal: 13, paddingVertical: 10, marginTop: 14, minWidth: 100, alignItems: "center" },
  destructiveButton: { backgroundColor: "#482722" },
  actionButtonText: { color: "#c7f36b", fontSize: 12, fontWeight: "800" },
  error: { color: "#ff9d8e", fontSize: 13, lineHeight: 19, marginTop: 14 },
  notice: { color: "#c7f36b", fontSize: 13, lineHeight: 19, marginTop: 14 },
});
