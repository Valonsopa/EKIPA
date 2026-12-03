import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import type { Activity, Match, MatchInvitation, MatchParticipant, SocialUser } from "../api";
import {
  acceptWaitlistOffer,
  checkInMatchParticipant,
  cancelMatchInvitation,
  cancelMatch,
  createMatch,
  declineWaitlistOffer,
  inviteToMatch,
  joinMatch,
  leaveMatch,
  listMatchInvitations,
  listMatchParticipants,
  listMatches,
  respondToMatchInvitation,
  SessionExpiredError,
  submitCasualMatchResult,
  waitlistForMatch,
} from "../api";
import { ReportButton } from "../moderation/ReportButton";
import { PrimaryButton, ThemedInput as TextInput } from "../theme/components";
import { SportSelector, useSportTheme } from "../theme/sportTheme";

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
  const { activeSportId, activeTheme, setActiveSport } = useSportTheme();
  const [activitySlug, setActivitySlug] = useState(selectedActivitySlugs[0] ?? "");
  const [filterActivitySlug, setFilterActivitySlug] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startDelay, setStartDelay] = useState<(typeof START_DELAYS)[number]>(1);
  const [maxPlayers, setMaxPlayers] = useState<(typeof PLAYER_CAPACITIES)[number]>(5);
  const [query, setQuery] = useState(initialQuery ?? "");
  const [matches, setMatches] = useState<Match[]>([]);
  const [invitations, setInvitations] = useState<MatchInvitation[]>([]);
  const [attendanceRosters, setAttendanceRosters] = useState<Record<string, MatchParticipant[]>>({});
  const [attendanceVisible, setAttendanceVisible] = useState<Record<string, boolean>>({});
  const [attendanceLoading, setAttendanceLoading] = useState("");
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

  async function toggleAttendance(matchId: string) {
    if (attendanceVisible[matchId]) {
      setAttendanceVisible((current) => ({ ...current, [matchId]: false }));
      return;
    }
    setAttendanceVisible((current) => ({ ...current, [matchId]: true }));
    setAttendanceLoading(matchId);
    setError("");
    try {
      const roster = await listMatchParticipants(matchId);
      setAttendanceRosters((current) => ({
        ...current,
        [matchId]: roster,
      }));
    } catch (reason) {
      if (reason instanceof SessionExpiredError) {
        onSessionExpired();
      } else {
        setError(copy.matchError);
      }
    } finally {
      setAttendanceLoading("");
    }
  }

  async function checkInParticipant(matchId: string, participantId: string) {
    await runMatchAction(matchId, async () => {
      await checkInMatchParticipant(matchId, participantId);
      const roster = await listMatchParticipants(matchId);
      setAttendanceRosters((current) => ({
        ...current,
        [matchId]: roster,
      }));
    }, copy.matchAttendanceCheckedIn);
  }

  useEffect(() => {
    void loadMatches();
  }, [filterActivitySlug]);

  useEffect(() => {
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

  useEffect(() => {
    if (activeSportId === "all") {
      setFilterActivitySlug("");
      return;
    }
    if (selectedActivitySlugs.includes(activeSportId)) {
      setActivitySlug(activeSportId);
      setFilterActivitySlug(activeSportId);
    }
  }, [activeSportId, selectedActivitySlugs]);

  function selectSport(sportId: string) {
    setActiveSport(sportId);
    setFilterActivitySlug(sportId === "all" ? "" : sportId);
    if (selectedActivitySlugs.includes(sportId)) setActivitySlug(sportId);
  }

  return (
    <View style={styles.screen}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.top}>
          <Text style={styles.wordmark}>EKIPA</Text>
          <Pressable accessibilityRole="button" onPress={onClose}>
            <Text style={styles.close}>{copy.close}</Text>
          </Pressable>
        </View>
        <Text style={styles.title}>{copy.matchesTitle}</Text>
        <Text style={styles.description}>{copy.matchesDescription}</Text>
        <SportSelector
          activities={selectedActivities}
          selectedSportId={activeSportId}
          allLabel={copy.allActivities}
          onSelect={selectSport}
        />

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
                    onPress={() => {
                      setActivitySlug(activity.slug);
                      setActiveSport(activity.slug);
                    }}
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
                style={[
                  styles.primaryButton,
                  { backgroundColor: activeTheme.accent },
                  (busy || title.trim().length < 3) && styles.disabled,
                ]}
              >
              {busy ? <ActivityIndicator color="#080D16" /> : (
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
          <ActivityIndicator color={activeTheme.accent} style={styles.loader} />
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
                    {copy.timeZoneNote}
                  </Text>
                  {match.description ? <Text style={styles.details}>{match.description}</Text> : null}
                  {match.viewerStatus !== "OWNER" ? (
                    <ReportButton
                      locale={locale}
                      targetType="MATCH"
                      targetId={match.id}
                      onSessionExpired={onSessionExpired}
                    />
                  ) : null}
                  {match.viewerStatus === "OWNER" && hasStarted && !hasEnded && match.status !== "CANCELLED" ? (
                    <>
                      <ActionButton
                        label={copy.matchAttendanceOpen}
                        busy={attendanceLoading === match.id}
                        onPress={() => void toggleAttendance(match.id)}
                      />
                      {attendanceVisible[match.id] ? (
                        <View style={styles.attendanceRoster}>
                          <Text style={styles.sectionTitle}>{copy.matchAttendanceHeading}</Text>
                          {(attendanceRosters[match.id] ?? []).map((participant) => (
                            <View key={participant.userId} style={styles.attendanceParticipant}>
                              <View style={styles.attendanceIdentity}>
                                <Text style={styles.details}>
                                  {participant.displayName} · @{participant.username}
                                </Text>
                                <Text style={styles.attendanceMeta}>
                                  {participant.checkedInAt
                                    ? copy.matchAttendanceCheckedIn
                                    : `${copy.matchAttendanceJoined} ${new Date(participant.joinedAt).toLocaleTimeString(locale, {
                                        timeZone: "Europe/Skopje",
                                        hour: "2-digit",
                                        minute: "2-digit",
                                      })}`}
                                </Text>
                              </View>
                              {participant.checkedInAt ? (
                                <Text style={styles.attendanceDone}>✓</Text>
                              ) : (
                                <ActionButton
                                  label={copy.matchAttendanceCheckIn}
                                  busy={actionBusy}
                                  disabled={actionBusy}
                                  onPress={() => void checkInParticipant(match.id, participant.userId)}
                                />
                              )}
                            </View>
                          ))}
                        </View>
                      ) : null}
                    </>
                  ) : null}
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
  const { activeTheme } = useSportTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        styles.chip,
        selected && { backgroundColor: activeTheme.accent, borderColor: activeTheme.accent },
      ]}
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
  return (
    <PrimaryButton
      label={label}
      onPress={onPress}
      loading={busy}
      disabled={disabled}
      destructive={destructive}
      style={styles.actionButton}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "transparent" },
  scroll: { flex: 1 },
  content: { width: "100%", maxWidth: 760, alignSelf: "center", padding: 20, paddingTop: 24, paddingBottom: 36 },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  wordmark: { color: "#FFFFFF", fontSize: 20, fontWeight: "900", letterSpacing: 3 },
  close: { color: "#A78BFA", fontSize: 14, fontWeight: "700", minHeight: 40, textAlignVertical: "center" },
  title: { color: "#FFFFFF", fontSize: 30, fontWeight: "800", marginTop: 24 },
  description: { color: "#9CA3AF", fontSize: 14, lineHeight: 21, marginTop: 9, marginBottom: 10 },
  sectionTitle: { color: "#FFFFFF", fontSize: 18, fontWeight: "800" },
  card: { backgroundColor: "#141D29", borderColor: "#283445", borderWidth: 1, borderRadius: 18, padding: 16, marginTop: 12 },
  invitation: { gap: 8, marginTop: 8 },
  label: { color: "#9CA3AF", fontSize: 12, fontWeight: "700", marginTop: 14 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  chip: { minHeight: 40, justifyContent: "center", borderWidth: 1, borderColor: "#344153", backgroundColor: "#141D29", borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
  chipText: { color: "#D1D5DB", fontSize: 12, fontWeight: "700" },
  chipTextSelected: { color: "#080D16" },
  input: { minHeight: 48, backgroundColor: "#141D29", borderColor: "#344153", borderWidth: 1, borderRadius: 12, color: "#FFFFFF", fontSize: 14, paddingHorizontal: 13, paddingVertical: 12, marginTop: 12 },
  multiline: { minHeight: 70, textAlignVertical: "top" },
  primaryButton: { minHeight: 48, backgroundColor: "#A78BFA", alignItems: "center", justifyContent: "center", borderRadius: 12, paddingVertical: 13, marginTop: 18 },
  primaryButtonText: { color: "#080D16", fontSize: 14, fontWeight: "800" },
  secondaryButton: { minHeight: 46, backgroundColor: "#141D29", borderColor: "#344153", borderWidth: 1, alignItems: "center", justifyContent: "center", borderRadius: 12, paddingVertical: 12, marginTop: 9 },
  secondaryButtonText: { color: "#D1D5DB", fontSize: 13, fontWeight: "800" },
  disabled: { opacity: 0.55 },
  listHeading: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 28 },
  refresh: { color: "#A78BFA", fontSize: 12, fontWeight: "700", minHeight: 40, textAlignVertical: "center" },
  loader: { marginTop: 24 },
  empty: { color: "#9CA3AF", fontSize: 14, marginTop: 24, textAlign: "center" },
  results: { marginTop: 12 },
  matchHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  matchStatus: { color: "#4ADE80", fontSize: 11, fontWeight: "800", textTransform: "uppercase" },
  matchTitle: { color: "#FFFFFF", fontSize: 17, fontWeight: "800", marginTop: 11 },
  details: { color: "#9CA3AF", fontSize: 13, lineHeight: 19, marginTop: 7 },
  actionButton: { alignSelf: "flex-start", marginTop: 14, minWidth: 100 },
  attendanceRoster: { marginTop: 14, gap: 10 },
  attendanceParticipant: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  attendanceIdentity: { flex: 1 },
  attendanceMeta: { color: "#9CA3AF", fontSize: 11, marginTop: 3 },
  attendanceDone: { color: "#4ADE80", fontSize: 18, fontWeight: "900", paddingHorizontal: 10 },
  error: { color: "#FCA5A5", fontSize: 13, lineHeight: 19, marginTop: 14 },
  notice: { color: "#4ADE80", fontSize: 13, lineHeight: 19, marginTop: 14 },
});
