import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import {
  assignTeamMatchReferee,
  challengeTeam,
  getMyProfile,
  listOfficialTeams,
  listTeamMatches,
  refereeCheckIn,
  reportNoShow,
  respondToTeamMatch,
  SessionExpiredError,
  type OfficialTeam,
  type TeamMatch,
  type TeamMatchRosterEntry,
} from "../api";
import { errorMessage } from "../i18n/errorMessages";
import { PrimaryButton, ThemedInput as TextInput } from "../theme/components";
import { AppCard, useSportTheme } from "../theme/sportTheme";
import { QrCheckInScreen } from "./QrCheckInScreen";

/** PROPOSED: start choices for a challenge, in hours from now, and the length of a team match. */
export const TEAM_MATCH_START_OPTIONS = [2, 24] as const;
export const TEAM_MATCH_MINUTES = 90;

type Props = {
  locale: Locale;
  onClose: () => void;
  onSessionExpired: () => void;
  /** Lets tests fix "now"; defaults to the device clock. */
  now?: () => number;
};

type QrView = { match: TeamMatch; mode: "show" | "scan" };

export function TeamMatchScreen({ locale, onClose, onSessionExpired, now = Date.now }: Props) {
  const copy = getCopy(locale);
  const { activeTheme } = useSportTheme();
  const [matches, setMatches] = useState<TeamMatch[] | null>(null);
  const [teams, setTeams] = useState<OfficialTeam[]>([]);
  const [myUserId, setMyUserId] = useState<string | null>(null);
  const [homeTeamId, setHomeTeamId] = useState("");
  const [awayTeamId, setAwayTeamId] = useState("");
  const [startHours, setStartHours] = useState<number>(TEAM_MATCH_START_OPTIONS[1]);
  const [location, setLocation] = useState("");
  const [message, setMessage] = useState("");
  const [refereeIds, setRefereeIds] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [qrView, setQrView] = useState<QrView | null>(null);

  const managedTeams = useMemo(
    () => teams.filter((team) => team.viewerStatus === "OWNER" || team.viewerStatus === "CAPTAIN"),
    [teams],
  );
  const homeTeam = managedTeams.find((team) => team.id === homeTeamId) ?? managedTeams[0];
  const opponents = homeTeam
    ? teams.filter((team) => team.activitySlug === homeTeam.activitySlug && team.id !== homeTeam.id)
    : [];

  const load = useCallback(async () => {
    try {
      const [loadedMatches, loadedTeams, profile] = await Promise.all([
        listTeamMatches(),
        listOfficialTeams(undefined, undefined, locale),
        getMyProfile(),
      ]);
      setMatches(loadedMatches);
      setTeams(loadedTeams);
      setMyUserId(profile.id);
      setError("");
    } catch (caught) {
      if (caught instanceof SessionExpiredError) return onSessionExpired();
      setError(errorMessage(caught, copy, copy.teamMatchError));
    }
  }, [copy, locale, onSessionExpired]);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(action: () => Promise<unknown>, success = "") {
    setBusy(true);
    setNotice("");
    try {
      await action();
      setError("");
      setNotice(success);
      await load();
    } catch (caught) {
      if (caught instanceof SessionExpiredError) onSessionExpired();
      else setError(errorMessage(caught, copy, copy.teamMatchError));
    } finally {
      setBusy(false);
    }
  }

  function sendChallenge() {
    if (!homeTeam || !awayTeamId) return;
    const start = new Date(now() + startHours * 3_600_000);
    start.setSeconds(0, 0);
    const end = new Date(start.getTime() + TEAM_MATCH_MINUTES * 60_000);
    void run(async () => {
      await challengeTeam({
        homeTeamId: homeTeam.id,
        awayTeamId,
        startAt: start.toISOString(),
        endAt: end.toISOString(),
        location: location.trim() || undefined,
        message: message.trim() || undefined,
      });
      setAwayTeamId("");
      setLocation("");
      setMessage("");
    });
  }

  if (qrView) {
    return (
      <QrCheckInScreen
        locale={locale}
        match={qrView.match}
        mode={qrView.mode}
        onClose={() => {
          setQrView(null);
          void load();
        }}
        onSessionExpired={onSessionExpired}
      />
    );
  }

  function statusLabel(match: TeamMatch) {
    switch (match.status) {
      case "PROPOSED":
        return copy.teamMatchStatusProposed;
      case "CONFIRMED":
        return copy.teamMatchStatusConfirmed;
      case "DECLINED":
        return copy.teamMatchStatusDeclined;
      default:
        return copy.teamMatchStatusCancelled;
    }
  }

  function checkInLabel(entry: TeamMatchRosterEntry) {
    if (!entry.checkedInAt) return copy.teamMatchNotCheckedIn;
    return entry.checkInMethod === "QR" ? copy.teamMatchCheckedInByQr : copy.teamMatchCheckedInByReferee;
  }

  function when(value: string) {
    return new Date(value).toLocaleString(locale, {
      timeZone: "Europe/Skopje",
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function renderMatch(match: TeamMatch) {
    const roles = match.viewerRoles;
    const manager = roles.includes("HOME_MANAGER") || roles.includes("AWAY_MANAGER");
    const referee = roles.includes("REFEREE");
    const participant = manager || referee || roles.includes("PLAYER");
    const live = match.status === "PROPOSED" || match.status === "CONFIRMED";
    const confirmed = match.status === "CONFIRMED";
    const started = now() >= new Date(match.startAt).getTime();
    const ended = now() >= new Date(match.endAt).getTime();
    const checkInOpen = confirmed && now() >= new Date(match.checkInOpensAt).getTime() && !ended;
    return (
      <AppCard key={match.id} style={styles.match}>
        <Text style={styles.teams}>
          {copy.teamMatchVersus.replace("{home}", match.homeTeamName).replace("{away}", match.awayTeamName)}
        </Text>
        <Text style={[styles.status, { color: activeTheme.accent }]}>{statusLabel(match)}</Text>
        <Text style={styles.meta}>{when(match.startAt)}{match.location ? ` · ${match.location}` : ""}</Text>
        {match.message ? <Text style={styles.message}>{match.message}</Text> : null}
        <Text style={styles.meta}>
          {match.refereeUsername ? copy.teamMatchReferee.replace("{name}", match.refereeUsername) : copy.teamMatchNoReferee}
        </Text>

        <View style={styles.actions}>
          {match.status === "PROPOSED" && roles.includes("AWAY_MANAGER") ? (
            <>
              <PrimaryButton label={copy.teamMatchAccept} disabled={busy} onPress={() => void run(() => respondToTeamMatch(match.id, "accept"))} />
              <PrimaryButton label={copy.teamMatchDecline} secondary disabled={busy} onPress={() => void run(() => respondToTeamMatch(match.id, "decline"))} />
            </>
          ) : null}
          {live && manager && !started ? (
            <PrimaryButton label={copy.teamMatchCancel} destructive disabled={busy} onPress={() => void run(() => respondToTeamMatch(match.id, "cancel"))} />
          ) : null}
          {checkInOpen && roles.includes("PLAYER") ? (
            <PrimaryButton label={copy.teamMatchShowQr} disabled={busy} onPress={() => setQrView({ match, mode: "show" })} />
          ) : null}
          {checkInOpen && (manager || referee) ? (
            <PrimaryButton label={copy.teamMatchScanQr} secondary disabled={busy} onPress={() => setQrView({ match, mode: "scan" })} />
          ) : null}
        </View>

        {live && roles.includes("HOME_MANAGER") && !ended ? (
          <View style={styles.refereeRow}>
            <TextInput
              value={refereeIds[match.id] ?? ""}
              onChangeText={(value) => setRefereeIds((current) => ({ ...current, [match.id]: value }))}
              placeholder={copy.teamMatchRefereeUserId}
              accessibilityLabel={copy.teamMatchRefereeUserId}
              autoCapitalize="none"
              style={styles.refereeInput}
            />
            <PrimaryButton
              label={copy.teamMatchAssignReferee}
              secondary
              disabled={busy || !(refereeIds[match.id] ?? "").trim()}
              onPress={() => void run(() => assignTeamMatchReferee(match.id, (refereeIds[match.id] ?? "").trim()))}
            />
          </View>
        ) : null}

        <Text style={styles.subheading}>{copy.teamMatchRosterTitle}</Text>
        {match.roster.length === 0 ? (
          <Text style={styles.meta}>{copy.teamMatchRosterPending}</Text>
        ) : (
          match.roster.map((entry) => (
            <View key={entry.userId} style={styles.rosterRow}>
              <View style={styles.rosterName}>
                <Text style={styles.player}>{entry.displayName}</Text>
                <Text style={styles.meta}>
                  @{entry.username} · {entry.teamId === match.homeTeamId ? match.homeTeamName : match.awayTeamName}
                </Text>
                <Text style={entry.checkedInAt ? styles.checkedIn : styles.meta}>{checkInLabel(entry)}</Text>
              </View>
              {referee && checkInOpen && !entry.checkedInAt ? (
                <PrimaryButton
                  label={copy.teamMatchRefereeCheckIn}
                  disabled={busy}
                  onPress={() => void run(() => refereeCheckIn(match.id, entry.userId))}
                />
              ) : null}
              {entry.reportedByViewer ? (
                <Text style={styles.meta}>{copy.teamMatchReported}</Text>
              ) : participant && confirmed && started && !entry.checkedInAt && entry.userId !== myUserId ? (
                <PrimaryButton
                  label={copy.teamMatchReportNoShow}
                  secondary
                  disabled={busy}
                  onPress={() => void run(() => reportNoShow(match.id, entry.userId), copy.teamMatchReportSent)}
                />
              ) : null}
            </View>
          ))
        )}
      </AppCard>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
      <View style={styles.top}>
        <Text style={styles.title}>{copy.teamMatchesTitle}</Text>
        <Pressable accessibilityRole="button" onPress={onClose}>
          <Text style={styles.close}>{copy.close}</Text>
        </Pressable>
      </View>
      <Text style={styles.description}>{copy.teamMatchesDescription}</Text>
      {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
      {notice ? <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text> : null}

      {managedTeams.length > 0 && homeTeam ? (
        <AppCard style={styles.form}>
          <Text style={styles.subheading}>{copy.teamMatchChallengeTitle}</Text>
          <Text style={styles.meta}>{copy.teamMatchHomeTeam}</Text>
          <View style={styles.chips}>
            {managedTeams.map((team) => (
              <Chip key={team.id} label={team.name} selected={team.id === homeTeam.id} accent={activeTheme.accent} onPress={() => {
                setHomeTeamId(team.id);
                setAwayTeamId("");
              }} />
            ))}
          </View>
          <Text style={styles.meta}>{copy.teamMatchOpponent}</Text>
          {opponents.length === 0 ? (
            <Text style={styles.meta}>{copy.teamMatchNoOpponents}</Text>
          ) : (
            <View style={styles.chips}>
              {opponents.map((team) => (
                <Chip key={team.id} label={team.name} selected={team.id === awayTeamId} accent={activeTheme.accent} onPress={() => setAwayTeamId(team.id)} />
              ))}
            </View>
          )}
          <View style={styles.chips}>
            {TEAM_MATCH_START_OPTIONS.map((hours) => (
              <Chip
                key={hours}
                label={hours === TEAM_MATCH_START_OPTIONS[0] ? copy.teamMatchStartSoon : copy.teamMatchStartTomorrow}
                selected={startHours === hours}
                accent={activeTheme.accent}
                onPress={() => setStartHours(hours)}
              />
            ))}
          </View>
          <TextInput value={location} onChangeText={setLocation} placeholder={copy.teamMatchLocation} accessibilityLabel={copy.teamMatchLocation} maxLength={160} />
          <TextInput value={message} onChangeText={setMessage} placeholder={copy.teamMatchMessage} accessibilityLabel={copy.teamMatchMessage} maxLength={280} />
          <PrimaryButton label={copy.teamMatchSendChallenge} loading={busy} disabled={!awayTeamId} onPress={sendChallenge} />
        </AppCard>
      ) : null}

      {matches === null ? (
        error ? null : <ActivityIndicator color={activeTheme.accent} />
      ) : matches.length === 0 ? (
        <AppCard>
          <Text style={styles.meta}>{copy.teamMatchEmpty}</Text>
        </AppCard>
      ) : (
        matches.map(renderMatch)
      )}
    </ScrollView>
  );
}

function Chip({ label, selected, accent, onPress }: { label: string; selected: boolean; accent: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, selected && { backgroundColor: accent, borderColor: accent }]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { width: "100%", maxWidth: 760, alignSelf: "center", padding: 20, paddingTop: 24, paddingBottom: 48, gap: 14 },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { color: "#FFFFFF", fontSize: 28, fontWeight: "800" },
  close: { color: "#A78BFA", fontWeight: "700", minHeight: 40, textAlignVertical: "center" },
  description: { color: "#9CA3AF", lineHeight: 20 },
  form: { gap: 10 },
  subheading: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { borderColor: "#344153", borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
  chipText: { color: "#D1D5DB", fontWeight: "700" },
  chipTextSelected: { color: "#080D16" },
  match: { gap: 8 },
  teams: { color: "#FFFFFF", fontSize: 18, fontWeight: "800" },
  status: { fontWeight: "700" },
  meta: { color: "#9CA3AF" },
  message: { color: "#E5E7EB" },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  refereeRow: { gap: 8 },
  refereeInput: { minHeight: 44 },
  rosterRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8, paddingVertical: 4 },
  rosterName: { flexShrink: 1, gap: 2 },
  player: { color: "#FFFFFF", fontWeight: "700" },
  checkedIn: { color: "#86EFAC", fontWeight: "700" },
  error: { color: "#FCA5A5" },
  notice: { color: "#86EFAC" },
});
