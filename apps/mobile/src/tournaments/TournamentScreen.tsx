import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import {
  assignFixtureReferee,
  confirmFixtureResult,
  createTournament,
  disputeFixtureResult,
  getTournament,
  listOfficialTeams,
  listTournaments,
  registerTournamentTeam,
  rejectFixtureDispute,
  resolveFixtureDispute,
  reviewFixtureDispute,
  SessionExpiredError,
  startTournament,
  submitFixtureResult,
  type Activity,
  type OfficialTeam,
  type Tournament,
  type TournamentFixture,
  type TournamentFormat,
  type TournamentStatus,
  type TournamentSummary,
} from "../api";
import { errorMessage } from "../i18n/errorMessages";
import { PrimaryButton, ThemedInput as TextInput } from "../theme/components";
import { AppCard, getSportTheme } from "../theme/sportTheme";
import { BracketView, fixtureStatusLabel } from "./BracketView";
import { StandingsView } from "./StandingsView";

/** PROPOSED: the group setups offered when creating a tournament (the server accepts 1-8 groups, 1-4 advancing). */
export const GROUP_COUNT_OPTIONS = [1, 2, 4] as const;
export const ADVANCE_OPTIONS = [1, 2] as const;

type Props = {
  locale: Locale;
  activities: Activity[];
  selectedActivitySlugs: string[];
  onClose: () => void;
  onSessionExpired: () => void;
};

type Copy = ReturnType<typeof getCopy>;

function statusLabel(copy: Copy, status: TournamentStatus): string {
  switch (status) {
    case "REGISTRATION":
      return copy.tournamentStatusRegistration;
    case "GROUP_STAGE":
      return copy.tournamentStatusGroupStage;
    case "KNOCKOUT":
      return copy.tournamentStatusKnockout;
    case "CANCELLED":
      return copy.tournamentStatusCancelled;
    default:
      return copy.tournamentStatusCompleted;
  }
}

function disputeLabel(copy: Copy, fixture: TournamentFixture): string | null {
  switch (fixture.result?.dispute?.status) {
    case "OPEN":
      return copy.disputeStatusOpen;
    case "UNDER_REVIEW":
      return copy.disputeStatusUnderReview;
    case "RESOLVED":
      return copy.disputeStatusResolved;
    case "REJECTED":
      return copy.disputeStatusRejected;
    default:
      return null;
  }
}

/** Reads a score field; null unless it is a whole number from 0 to 999. */
export function parseScore(value: string): number | null {
  if (!/^\d{1,3}$/.test(value.trim())) return null;
  return Number(value.trim());
}

export function TournamentScreen({ locale, activities, selectedActivitySlugs, onClose, onSessionExpired }: Props) {
  const copy = getCopy(locale);
  const [tournaments, setTournaments] = useState<TournamentSummary[] | null>(null);
  const [selected, setSelected] = useState<Tournament | null>(null);
  const [teams, setTeams] = useState<OfficialTeam[]>([]);
  const [fixtureId, setFixtureId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [activitySlug, setActivitySlug] = useState<string>("");
  const [format, setFormat] = useState<TournamentFormat>("GROUPS_KNOCKOUT");
  const [groupCount, setGroupCount] = useState<number>(GROUP_COUNT_OPTIONS[1]);
  const [advance, setAdvance] = useState<number>(ADVANCE_OPTIONS[1]);
  const [homeScore, setHomeScore] = useState("");
  const [awayScore, setAwayScore] = useState("");
  const [reason, setReason] = useState("");
  const [refereeId, setRefereeId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const activityChoices = useMemo(() => {
    const chosen = activities.filter((activity) => selectedActivitySlugs.includes(activity.slug));
    return chosen.length > 0 ? chosen : activities;
  }, [activities, selectedActivitySlugs]);
  const createActivity = activitySlug || activityChoices[0]?.slug || "";

  const fail = useCallback(
    (caught: unknown) => {
      if (caught instanceof SessionExpiredError) onSessionExpired();
      else setError(errorMessage(caught, copy, copy.tournamentError));
    },
    [copy, onSessionExpired],
  );

  const loadList = useCallback(async () => {
    try {
      const [loaded, myTeams] = await Promise.all([listTournaments(), listOfficialTeams(undefined, undefined, locale)]);
      setTournaments(loaded);
      setTeams(myTeams);
      setError("");
    } catch (caught) {
      fail(caught);
    }
  }, [fail, locale]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  async function open(tournamentId: string) {
    setBusy(true);
    try {
      setSelected(await getTournament(tournamentId));
      setFixtureId(null);
      setError("");
    } catch (caught) {
      fail(caught);
    } finally {
      setBusy(false);
    }
  }

  /** Runs an action on the open tournament, then reloads it so bracket, standings and ratings are current. */
  async function act(action: () => Promise<unknown>) {
    if (!selected) return;
    setBusy(true);
    try {
      await action();
      setSelected(await getTournament(selected.id));
      setError("");
      setHomeScore("");
      setAwayScore("");
      setReason("");
    } catch (caught) {
      fail(caught);
    } finally {
      setBusy(false);
    }
  }

  async function create() {
    setBusy(true);
    try {
      const created = await createTournament({
        activitySlug: createActivity,
        name: name.trim(),
        format,
        ...(format === "GROUPS_KNOCKOUT" ? { groupCount, advancePerGroup: advance } : {}),
      });
      setName("");
      setSelected(created);
      setError("");
      void loadList();
    } catch (caught) {
      fail(caught);
    } finally {
      setBusy(false);
    }
  }

  if (selected) {
    const theme = getSportTheme(selected.activitySlug);
    const organiser = selected.viewerRoles.includes("ORGANISER");
    const registered = new Set(selected.teams.map((team) => team.teamId));
    const registrable = teams.filter(
      (team) =>
        (team.viewerStatus === "OWNER" || team.viewerStatus === "CAPTAIN") &&
        team.activitySlug === selected.activitySlug &&
        !registered.has(team.id),
    );
    const groupGames = selected.fixtures.filter((fixture) => fixture.stage === "GROUP");
    const fixture = selected.fixtures.find((candidate) => candidate.id === fixtureId) ?? null;
    return (
      <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
        <View style={styles.top}>
          <Pressable accessibilityRole="button" onPress={() => setSelected(null)}>
            <Text style={[styles.link, { color: theme.accent }]}>{copy.tournamentBack}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={onClose}>
            <Text style={styles.link}>{copy.close}</Text>
          </Pressable>
        </View>
        <Text style={styles.title}>{selected.name}</Text>
        <Text style={[styles.status, { color: theme.accent }]}>{statusLabel(copy, selected.status)}</Text>
        <Text style={styles.meta}>{copy.tournamentOrganiser.replace("{name}", selected.organiserUsername)}</Text>
        {selected.championTeamName ? (
          <Text style={[styles.champion, { color: theme.accent }]}>
            {copy.tournamentChampion.replace("{name}", selected.championTeamName)}
          </Text>
        ) : null}
        {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}

        {selected.status === "REGISTRATION" ? (
          <AppCard style={styles.card}>
            {registrable.map((team) => (
              <PrimaryButton
                key={team.id}
                label={copy.tournamentRegisterTeam.replace("{name}", team.name)}
                secondary
                disabled={busy}
                onPress={() => void act(() => registerTournamentTeam(selected.id, team.id))}
              />
            ))}
            {organiser ? (
              <PrimaryButton
                label={copy.tournamentStart}
                disabled={busy}
                onPress={() => void act(() => startTournament(selected.id))}
              />
            ) : null}
          </AppCard>
        ) : null}

        <AppCard style={styles.card}>
          <Text style={styles.subheading}>{copy.tournamentTeamsTitle}</Text>
          {selected.teams.map((team) => (
            <View key={team.teamId} style={styles.teamRow}>
              <Text style={styles.teamName}>{team.name}</Text>
              <Text style={styles.meta}>
                {[
                  team.seed === null ? null : copy.tournamentSeed.replace("{seed}", String(team.seed)),
                  copy.tournamentRating.replace("{rating}", String(team.rating)),
                ]
                  .filter((part): part is string => part !== null)
                  .join(" · ")}
              </Text>
            </View>
          ))}
        </AppCard>

        <StandingsView locale={locale} groups={selected.groups} activitySlug={selected.activitySlug} />

        {groupGames.length > 0 ? (
          <View style={styles.card}>
            <Text style={styles.subheading}>{copy.tournamentGroupGamesTitle}</Text>
            {groupGames.map((game) => (
              <Pressable
                key={game.id}
                testID={`group-fixture-${game.id}`}
                accessibilityRole="button"
                accessibilityState={{ selected: game.id === fixtureId }}
                onPress={() => setFixtureId(game.id)}
                style={[styles.groupGame, game.id === fixtureId && { borderColor: theme.accent }]}
              >
                <Text style={styles.teamName}>
                  {copy.fixtureVersus
                    .replace("{home}", game.homeTeamName ?? copy.bracketToBeDecided)
                    .replace("{away}", game.awayTeamName ?? copy.bracketToBeDecided)}
                  {game.status === "COMPLETED" ? `  ${game.homeScore}–${game.awayScore}` : ""}
                </Text>
                <Text style={styles.meta}>
                  {copy.tournamentGroup.replace("{label}", game.groupLabel ?? "")} · {fixtureStatusLabel(copy, game)}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        <BracketView
          locale={locale}
          fixtures={selected.fixtures}
          activitySlug={selected.activitySlug}
          selectedFixtureId={fixtureId}
          onSelectFixture={(chosen) => setFixtureId(chosen.id)}
        />

        {fixture ? (
          <FixturePanel
            copy={copy}
            tournament={selected}
            fixture={fixture}
            organiser={organiser}
            busy={busy}
            homeScore={homeScore}
            awayScore={awayScore}
            reason={reason}
            refereeId={refereeId}
            onHomeScore={setHomeScore}
            onAwayScore={setAwayScore}
            onReason={setReason}
            onRefereeId={setRefereeId}
            act={act}
          />
        ) : null}
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
      <View style={styles.top}>
        <Text style={styles.title}>{copy.tournamentsTitle}</Text>
        <Pressable accessibilityRole="button" onPress={onClose}>
          <Text style={styles.link}>{copy.close}</Text>
        </Pressable>
      </View>
      <Text style={styles.meta}>{copy.tournamentsDescription}</Text>
      {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}

      <AppCard style={styles.card}>
        <Text style={styles.subheading}>{copy.tournamentCreateTitle}</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder={copy.tournamentName}
          accessibilityLabel={copy.tournamentName}
          maxLength={120}
        />
        <View style={styles.chips}>
          {activityChoices.map((activity) => (
            <Chip
              key={activity.slug}
              label={activity.name}
              selected={activity.slug === createActivity}
              accent={getSportTheme(activity.slug).accent}
              onPress={() => setActivitySlug(activity.slug)}
            />
          ))}
        </View>
        <View style={styles.chips}>
          <Chip
            label={copy.tournamentFormatGroups}
            selected={format === "GROUPS_KNOCKOUT"}
            accent={getSportTheme(createActivity).accent}
            onPress={() => setFormat("GROUPS_KNOCKOUT")}
          />
          <Chip
            label={copy.tournamentFormatKnockout}
            selected={format === "KNOCKOUT"}
            accent={getSportTheme(createActivity).accent}
            onPress={() => setFormat("KNOCKOUT")}
          />
        </View>
        {format === "GROUPS_KNOCKOUT" ? (
          <>
            <View style={styles.chips}>
              {GROUP_COUNT_OPTIONS.map((count) => (
                <Chip
                  key={count}
                  label={copy.tournamentGroupCount.replace("{count}", String(count))}
                  selected={groupCount === count}
                  accent={getSportTheme(createActivity).accent}
                  onPress={() => setGroupCount(count)}
                />
              ))}
            </View>
            <View style={styles.chips}>
              {ADVANCE_OPTIONS.map((count) => (
                <Chip
                  key={count}
                  label={copy.tournamentAdvancePerGroup.replace("{count}", String(count))}
                  selected={advance === count}
                  accent={getSportTheme(createActivity).accent}
                  onPress={() => setAdvance(count)}
                />
              ))}
            </View>
          </>
        ) : null}
        <PrimaryButton
          label={copy.tournamentCreate}
          loading={busy}
          disabled={!name.trim() || !createActivity}
          onPress={() => void create()}
        />
      </AppCard>

      {tournaments === null ? (
        error ? null : <ActivityIndicator color="#A78BFA" />
      ) : tournaments.length === 0 ? (
        <AppCard>
          <Text style={styles.meta}>{copy.tournamentsEmpty}</Text>
        </AppCard>
      ) : (
        tournaments.map((tournament) => (
          <Pressable
            key={tournament.id}
            testID={`tournament-${tournament.id}`}
            accessibilityRole="button"
            onPress={() => void open(tournament.id)}
          >
            <AppCard style={styles.card}>
              <Text style={styles.teamName}>{tournament.name}</Text>
              <Text style={[styles.status, { color: getSportTheme(tournament.activitySlug).accent }]}>
                {statusLabel(copy, tournament.status)}
              </Text>
              <Text style={styles.meta}>
                {copy.tournamentTeamsCount.replace("{count}", String(tournament.teamCount))} ·{" "}
                {copy.tournamentOrganiser.replace("{name}", tournament.organiserUsername)}
              </Text>
              {tournament.championTeamName ? (
                <Text style={styles.meta}>{copy.tournamentChampion.replace("{name}", tournament.championTeamName)}</Text>
              ) : null}
            </AppCard>
          </Pressable>
        ))
      )}
    </ScrollView>
  );
}

/**
 * What the viewer can do with one fixture: officials enter the score; the referee or organiser confirms it; the two
 * teams can dispute it once; the organiser reviews, resolves or rejects a dispute and assigns referees.
 */
function FixturePanel({
  copy,
  tournament,
  fixture,
  organiser,
  busy,
  homeScore,
  awayScore,
  reason,
  refereeId,
  onHomeScore,
  onAwayScore,
  onReason,
  onRefereeId,
  act,
}: {
  copy: Copy;
  tournament: Tournament;
  fixture: TournamentFixture;
  organiser: boolean;
  busy: boolean;
  homeScore: string;
  awayScore: string;
  reason: string;
  refereeId: string;
  onHomeScore: (value: string) => void;
  onAwayScore: (value: string) => void;
  onReason: (value: string) => void;
  onRefereeId: (value: string) => void;
  act: (action: () => Promise<unknown>) => Promise<void>;
}) {
  const referee = fixture.viewerRoles.includes("REFEREE");
  const manager = fixture.viewerRoles.includes("HOME_MANAGER") || fixture.viewerRoles.includes("AWAY_MANAGER");
  const result = fixture.result;
  const dispute = result?.dispute ?? null;
  const home = parseScore(homeScore);
  const away = parseScore(awayScore);
  const scoresValid = home !== null && away !== null;
  const canEnterScore = fixture.status === "READY" && !result && (organiser || referee || manager);
  const canResolve = organiser && dispute?.status === "UNDER_REVIEW";
  const disputeText = disputeLabel(copy, fixture);
  return (
    <AppCard style={styles.card}>
      <Text style={styles.subheading} testID="fixture-panel-title">
        {copy.fixtureVersus
          .replace("{home}", fixture.homeTeamName ?? copy.bracketToBeDecided)
          .replace("{away}", fixture.awayTeamName ?? copy.bracketToBeDecided)}
      </Text>
      <Text style={styles.meta}>{fixtureStatusLabel(copy, fixture)}</Text>
      {result?.status === "VERIFIED" ? <Text style={styles.verified}>{copy.fixtureResultVerified}</Text> : null}
      {disputeText ? <Text style={styles.meta}>{disputeText}</Text> : null}
      <Text style={styles.meta}>
        {fixture.refereeUsername ? copy.teamMatchReferee.replace("{name}", fixture.refereeUsername) : copy.teamMatchNoReferee}
      </Text>

      {canEnterScore || canResolve ? (
        <View style={styles.scores}>
          <TextInput
            value={homeScore}
            onChangeText={onHomeScore}
            placeholder={copy.fixtureHomeScore}
            accessibilityLabel={copy.fixtureHomeScore}
            keyboardType="number-pad"
            maxLength={3}
            style={styles.scoreInput}
          />
          <TextInput
            value={awayScore}
            onChangeText={onAwayScore}
            placeholder={copy.fixtureAwayScore}
            accessibilityLabel={copy.fixtureAwayScore}
            keyboardType="number-pad"
            maxLength={3}
            style={styles.scoreInput}
          />
        </View>
      ) : null}
      <View style={styles.actions}>
        {canEnterScore ? (
          <PrimaryButton
            label={copy.fixtureSubmitScore}
            disabled={busy || !scoresValid}
            onPress={() => void act(() => submitFixtureResult(tournament.id, fixture.id, home ?? 0, away ?? 0))}
          />
        ) : null}
        {result?.status === "SUBMITTED" && (organiser || referee) ? (
          <PrimaryButton
            label={copy.fixtureConfirm}
            disabled={busy}
            onPress={() => void act(() => confirmFixtureResult(tournament.id, fixture.id))}
          />
        ) : null}
        {organiser && dispute?.status === "OPEN" ? (
          <PrimaryButton
            label={copy.fixtureReview}
            disabled={busy}
            onPress={() => void act(() => reviewFixtureDispute(tournament.id, fixture.id))}
          />
        ) : null}
        {canResolve ? (
          <>
            <PrimaryButton
              label={copy.fixtureResolve}
              disabled={busy || !scoresValid}
              onPress={() => void act(() => resolveFixtureDispute(tournament.id, fixture.id, home ?? 0, away ?? 0))}
            />
            <PrimaryButton
              label={copy.fixtureReject}
              secondary
              disabled={busy}
              onPress={() => void act(() => rejectFixtureDispute(tournament.id, fixture.id))}
            />
          </>
        ) : null}
      </View>

      {result?.status === "SUBMITTED" && manager && !dispute ? (
        <View style={styles.form}>
          <TextInput
            value={reason}
            onChangeText={onReason}
            placeholder={copy.fixtureDisputeReason}
            accessibilityLabel={copy.fixtureDisputeReason}
            maxLength={500}
          />
          <PrimaryButton
            label={copy.fixtureDispute}
            destructive
            disabled={busy || !reason.trim()}
            onPress={() => void act(() => disputeFixtureResult(tournament.id, fixture.id, reason.trim()))}
          />
        </View>
      ) : null}

      {organiser && fixture.status !== "COMPLETED" && fixture.status !== "BYE" ? (
        <View style={styles.form}>
          <TextInput
            value={refereeId}
            onChangeText={onRefereeId}
            placeholder={copy.teamMatchRefereeUserId}
            accessibilityLabel={copy.teamMatchRefereeUserId}
            autoCapitalize="none"
          />
          <PrimaryButton
            label={copy.teamMatchAssignReferee}
            secondary
            disabled={busy || !refereeId.trim()}
            onPress={() => void act(() => assignFixtureReferee(tournament.id, fixture.id, refereeId.trim()))}
          />
        </View>
      ) : null}
    </AppCard>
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
  link: { color: "#A78BFA", fontWeight: "700", minHeight: 40, textAlignVertical: "center" },
  status: { fontWeight: "700" },
  champion: { fontSize: 18, fontWeight: "800" },
  card: { gap: 8 },
  subheading: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  meta: { color: "#9CA3AF" },
  verified: { color: "#86EFAC", fontWeight: "700" },
  teamRow: { gap: 2, paddingVertical: 2 },
  teamName: { color: "#FFFFFF", fontWeight: "700" },
  groupGame: { borderWidth: 1, borderColor: "#344153", borderRadius: 12, padding: 10, gap: 2, backgroundColor: "#111827" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { borderColor: "#344153", borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
  chipText: { color: "#D1D5DB", fontWeight: "700" },
  chipTextSelected: { color: "#080D16" },
  scores: { flexDirection: "row", gap: 8 },
  scoreInput: { flex: 1, minHeight: 44 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  form: { gap: 8 },
  error: { color: "#FCA5A5" },
});
