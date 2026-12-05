import { useCallback, useEffect, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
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
import { PlayerPicker } from "../components/PlayerPicker";
import { formatDateTime, formatShortDate, formatTime } from "../lib/time";
import {
  AppText,
  Banner,
  Button,
  ChipRow,
  EmptyState,
  ErrorState,
  InlineMessage,
  ListRow,
  LoadingState,
  Screen,
  SectionHeader,
  StatusBadge,
  TextField,
  fill,
  space,
  useToast,
} from "../theme";
import { useHardwareBack } from "../app/navigation";
import { QrCheckInScreen } from "./QrCheckInScreen";

/** PROPOSED: start choices for a challenge, in hours from now, and the length of a team match. */
export const TEAM_MATCH_START_OPTIONS = [2, 24] as const;
export const TEAM_MATCH_MINUTES = 90;

type Props = {
  locale: Locale;
  onClose: () => void;
  /** Screen-reader label of the back button, naming the real parent ("Back to Home"). Default: back to Teams. */
  backLabel?: string;
  onSessionExpired: () => void;
  /** Lets tests fix "now"; defaults to the device clock. */
  now?: () => number;
};

type QrView = { match: TeamMatch; mode: "show" | "scan" };

export function TeamMatchScreen({ locale, onClose, backLabel, onSessionExpired, now = Date.now }: Props) {
  const copy = getCopy(locale);
  const toast = useToast();
  const [opponentError, setOpponentError] = useState<string | undefined>();
  const [matches, setMatches] = useState<TeamMatch[] | null>(null);
  const [teams, setTeams] = useState<OfficialTeam[]>([]);
  const [myUserId, setMyUserId] = useState<string | null>(null);
  const [homeTeamId, setHomeTeamId] = useState("");
  const [awayTeamId, setAwayTeamId] = useState("");
  const [startHours, setStartHours] = useState<number>(TEAM_MATCH_START_OPTIONS[1]);
  const [location, setLocation] = useState("");
  const [message, setMessage] = useState("");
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
      if (success) toast.show(success);
      await load();
    } catch (caught) {
      if (caught instanceof SessionExpiredError) onSessionExpired();
      else setError(errorMessage(caught, copy, copy.teamMatchError));
    } finally {
      setBusy(false);
    }
  }

  function sendChallenge() {
    if (!homeTeam) return;
    if (!awayTeamId) {
      setOpponentError(copy.teamMatchUi.opponentRequired);
      return;
    }
    setOpponentError(undefined);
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
    }, copy.teamMatchUi.challengeSent);
  }

  const closeQr = useCallback(() => {
    setQrView(null);
    void load();
  }, [load]);
  useHardwareBack(qrView !== null, closeQr);

  if (qrView) {
    return (
      <QrCheckInScreen
        locale={locale}
        match={qrView.match}
        mode={qrView.mode}
        onClose={closeQr}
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
    return `${formatShortDate(locale, value)} ${formatTime(locale, value)}`;
  }

  function badge(match: TeamMatch) {
    switch (match.status) {
      case "CONFIRMED":
        return <StatusBadge status="confirmed" locale={locale} label={statusLabel(match)} />;
      case "PROPOSED":
        return <StatusBadge status="pending" locale={locale} label={statusLabel(match)} />;
      default:
        return <StatusBadge status="cancelled" locale={locale} label={statusLabel(match)} />;
    }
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
      <View key={match.id} style={styles.match}>
        <AppText variant="rowTitle">{fill(copy.teamMatchVersus, { home: match.homeTeamName, away: match.awayTeamName })}</AppText>
        <View style={styles.row}>{badge(match)}</View>
        <AppText color="textSecondary">{`${when(match.startAt)}${match.location ? ` · ${match.location}` : ""}`}</AppText>
        {match.message ? <AppText>{match.message}</AppText> : null}
        <AppText variant="caption" color="textSecondary">
          {match.refereeUsername ? fill(copy.teamMatchReferee, { name: match.refereeUsername }) : copy.teamMatchNoReferee}
        </AppText>

        <View style={styles.actions}>
          {match.status === "PROPOSED" && roles.includes("AWAY_MANAGER") ? (
            <>
              <Button size="sm" fullWidth={false} label={copy.teamMatchAccept} onPress={() => void run(() => respondToTeamMatch(match.id, "accept"))} />
              <Button size="sm" variant="secondary" fullWidth={false} label={copy.teamMatchDecline} onPress={() => void run(() => respondToTeamMatch(match.id, "decline"))} />
            </>
          ) : null}
          {live && manager && !started ? (
            <Button size="sm" variant="destructiveSecondary" fullWidth={false} label={copy.teamMatchCancel} onPress={() => void run(() => respondToTeamMatch(match.id, "cancel"))} />
          ) : null}
          {checkInOpen && roles.includes("PLAYER") ? (
            <Button size="sm" fullWidth={false} icon="checkIn" label={copy.teamMatchShowQr} onPress={() => setQrView({ match, mode: "show" })} />
          ) : null}
          {checkInOpen && (manager || referee) ? (
            <Button size="sm" variant="secondary" fullWidth={false} icon="checkIn" label={copy.teamMatchScanQr} onPress={() => setQrView({ match, mode: "scan" })} />
          ) : null}
        </View>

        {live && roles.includes("HOME_MANAGER") && !ended ? (
          <PlayerPicker
            locale={locale}
            label={copy.teamMatchUi.refereeLabel}
            actionLabel={copy.teamMatchUi.assign}
            excludeIds={match.roster.map((entry) => entry.userId)}
            onSessionExpired={onSessionExpired}
            onPick={(player) => run(() => assignTeamMatchReferee(match.id, player.id), copy.teamMatchUi.refereeAssigned)}
            testID={`referee-picker-${match.id}`}
          />
        ) : null}

        <AppText variant="label" color="textSecondary">
          {copy.teamMatchRosterTitle}
        </AppText>
        {match.roster.length === 0 ? (
          <AppText color="textSecondary">{copy.teamMatchRosterPending}</AppText>
        ) : (
          match.roster.map((entry) => (
            <ListRow
              key={entry.userId}
              title={entry.displayName}
              subtitle={`@${entry.username} · ${entry.teamId === match.homeTeamId ? match.homeTeamName : match.awayTeamName}`}
              meta={checkInLabel(entry)}
              trailing={
                referee && checkInOpen && !entry.checkedInAt ? (
                  <Button size="sm" fullWidth={false} label={copy.teamMatchRefereeCheckIn} onPress={() => void run(() => refereeCheckIn(match.id, entry.userId))} />
                ) : entry.reportedByViewer ? (
                  <AppText variant="caption" color="textSecondary">
                    {copy.teamMatchReported}
                  </AppText>
                ) : participant && confirmed && started && !entry.checkedInAt && entry.userId !== myUserId ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    fullWidth={false}
                    label={copy.teamMatchReportNoShow}
                    onPress={() => void run(() => reportNoShow(match.id, entry.userId), copy.teamMatchReportSent)}
                  />
                ) : undefined
              }
            />
          ))
        )}
      </View>
    );
  }

  return (
    <Screen
      header={{ title: copy.teamMatchesTitle, back: { onPress: onClose, accessibilityLabel: backLabel ?? fill(copy.ui.backTo, { parent: copy.ui.tabTeams }) } }}
      bottom="safeArea"
      keyboardAvoiding
      testID="team-matches"
    >
      <View style={styles.sections}>
        <AppText color="textSecondary">{copy.teamMatchesDescription}</AppText>
        {error ? <Banner tone="error" locale={locale} message={error} onDismiss={() => setError("")} /> : null}
        {notice ? <InlineMessage tone="success" message={notice} /> : null}

        {/* The user's matches come first; challenging a team is the secondary task below them. */}
        <View style={styles.form}>
          <SectionHeader title={copy.teamMatchUi.listTitle} />
          {matches === null ? (
            error ? <ErrorState locale={locale} message={error} onRetry={() => void load()} /> : <LoadingState locale={locale} rows={2} />
          ) : matches.length === 0 ? (
            <EmptyState title={copy.teamMatchEmpty} body={copy.teamMatchUi.emptyBody} icon="referee" />
          ) : (
            matches.map(renderMatch)
          )}
        </View>

        {managedTeams.length > 0 && homeTeam ? (
          <View style={styles.form}>
            <SectionHeader title={copy.teamMatchChallengeTitle} />
            <AppText variant="label">{copy.teamMatchHomeTeam}</AppText>
            <ChipRow
              options={managedTeams.map((team) => ({ value: team.id, label: team.name }))}
              selected={homeTeam.id}
              onToggle={(id) => {
                setHomeTeamId(id);
                setAwayTeamId("");
              }}
              accessibilityLabel={copy.teamMatchHomeTeam}
              locale={locale}
            />
            <AppText variant="label">{copy.teamMatchOpponent}</AppText>
            {opponents.length === 0 ? (
              <AppText color="textSecondary">{copy.teamMatchNoOpponents}</AppText>
            ) : (
              <ChipRow
                options={opponents.map((team) => ({ value: team.id, label: team.name }))}
                selected={awayTeamId || null}
                onToggle={(id) => {
                  setAwayTeamId(id);
                  setOpponentError(undefined);
                }}
                accessibilityLabel={copy.teamMatchOpponent}
                locale={locale}
              />
            )}
            {opponentError ? (
              <AppText variant="caption" color="error">
                {opponentError}
              </AppText>
            ) : null}
            <AppText variant="label">{copy.teamMatchUi.when}</AppText>
            <ChipRow
              options={TEAM_MATCH_START_OPTIONS.map((hours) => ({
                value: String(hours),
                label: hours === TEAM_MATCH_START_OPTIONS[0] ? copy.teamMatchStartSoon : copy.teamMatchStartTomorrow,
              }))}
              selected={String(startHours)}
              onToggle={(value) => setStartHours(Number(value))}
              accessibilityLabel={copy.teamMatchUi.when}
              locale={locale}
            />
            <AppText variant="caption" color="textSecondary">
              {formatDateTime(locale, new Date(now() + startHours * 3_600_000))}
            </AppText>
            <TextField
              label={copy.teamMatchLocation}
              locale={locale}
              value={location}
              onChangeText={setLocation}
              helper={copy.teamMatchUi.locationHelper}
              maxLength={160}
            />
            <TextField
              label={copy.teamMatchMessage}
              locale={locale}
              value={message}
              onChangeText={setMessage}
              helper={copy.teamMatchUi.messageHelper}
              maxLength={280}
            />
            <Button label={copy.teamMatchSendChallenge} loading={busy} onPress={sendChallenge} />
          </View>
        ) : null}

      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  sections: { gap: space[6], paddingTop: space[2] },
  form: { gap: space[3] },
  match: { gap: space[2], paddingVertical: space[3] },
  row: { flexDirection: "row" },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space[2] },
});
