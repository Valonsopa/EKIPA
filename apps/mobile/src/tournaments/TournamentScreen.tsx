import { useCallback, useEffect, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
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
  ApiError,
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
import { PlayerPicker } from "../components/PlayerPicker";
import { errorMessage } from "../i18n/errorMessages";
import {
  AppText,
  Banner,
  Button,
  ChipRow,
  EmptyState,
  ListRow,
  InlineMessage,
  RowGroup,
  LoadingState,
  Screen,
  SectionHeader,
  StatusBadge,
  TextField,
  fill,
  plural,
  space,
  useToast,
  type BadgeStatus,
} from "../theme";
import { useHardwareBack } from "../app/navigation";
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
  /** Screen-reader label of the back button, naming the real parent ("Back to Home"). Default: back to Teams. */
  backLabel?: string;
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

function statusBadge(status: TournamentStatus): BadgeStatus {
  switch (status) {
    case "REGISTRATION":
      return "open";
    case "GROUP_STAGE":
    case "KNOCKOUT":
      return "live";
    case "CANCELLED":
      return "cancelled";
    default:
      return "finished";
  }
}

export const TOURNAMENT_NAME_MIN = 3;
export const TOURNAMENT_NAME_MAX = 120;

/** Reads a score field; null unless it is a whole number from 0 to 999. */
export function parseScore(value: string): number | null {
  if (!/^\d{1,3}$/.test(value.trim())) return null;
  return Number(value.trim());
}

export function TournamentScreen({ locale, activities, selectedActivitySlugs, onClose, backLabel, onSessionExpired }: Props) {
  const copy = getCopy(locale);
  const t = copy.tournamentUi;
  const toast = useToast();
  const [tournaments, setTournaments] = useState<TournamentSummary[] | null>(null);
  const [selected, setSelected] = useState<Tournament | null>(null);
  const [teams, setTeams] = useState<OfficialTeam[]>([]);
  const [fixtureId, setFixtureId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState<string | undefined>(undefined);
  const [activitySlug, setActivitySlug] = useState<string>("");
  const [format, setFormat] = useState<TournamentFormat>("GROUPS_KNOCKOUT");
  const [groupCount, setGroupCount] = useState<number>(GROUP_COUNT_OPTIONS[1]);
  const [advance, setAdvance] = useState<number>(ADVANCE_OPTIONS[1]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Organising is not offered to everyone: the form stays behind one quiet row until someone asks for it.
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");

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
  async function act(action: () => Promise<unknown>, success?: string): Promise<boolean> {
    if (!selected) return false;
    setBusy(true);
    try {
      await action();
      setSelected(await getTournament(selected.id));
      setError("");
      if (success) toast.show(success);
      return true;
    } catch (caught) {
      fail(caught);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function create() {
    const trimmed = name.trim();
    if (trimmed.length < TOURNAMENT_NAME_MIN) {
      setNameError(t.nameRequired);
      return;
    }
    setNameError(undefined);
    setBusy(true);
    try {
      const created = await createTournament({
        activitySlug: createActivity,
        name: trimmed,
        format,
        ...(format === "GROUPS_KNOCKOUT" ? { groupCount, advancePerGroup: advance } : {}),
      });
      setName("");
      setSelected(created);
      setError("");
      toast.show(t.created);
      setCreating(false);
      setCreateError("");
      void loadList();
    } catch (caught) {
      // The server refuses accounts that may not organise: say so next to the form, in plain words.
      if (caught instanceof ApiError && (caught.status === 403 || caught.code === "TEAM_CREATOR_LICENCE_REQUIRED")) {
        if (caught.code === "EMAIL_NOT_VERIFIED") setCreateError(errorMessage(caught, copy, t.createRefused));
        else setCreateError(t.createRefused);
      } else if (caught instanceof SessionExpiredError) onSessionExpired();
      else setCreateError(errorMessage(caught, copy, copy.tournamentError));
    } finally {
      setBusy(false);
    }
  }

  const errorBanner = error ? <Banner tone="error" locale={locale} message={error} onDismiss={() => setError("")} /> : null;

  const closeDetail = useCallback(() => setSelected(null), []);
  useHardwareBack(selected !== null, closeDetail);

  if (selected) {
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
      <Screen
        header={{ title: selected.name, back: { onPress: closeDetail, accessibilityLabel: fill(copy.ui.backTo, { parent: copy.tournamentsTitle }) } }}
        bottom="safeArea"
        keyboardAvoiding
        testID="tournament-detail"
      >
        <View style={styles.sections}>
          <View style={styles.stack}>
            <View style={styles.row}>
              <StatusBadge status={statusBadge(selected.status)} locale={locale} label={statusLabel(copy, selected.status)} />
            </View>
            <AppText color="textSecondary">{fill(copy.tournamentOrganiser, { name: selected.organiserUsername })}</AppText>
            {selected.championTeamName ? (
              <AppText variant="headline">{fill(copy.tournamentChampion, { name: selected.championTeamName })}</AppText>
            ) : null}
          </View>
          {errorBanner}

          {selected.status === "REGISTRATION" ? (
            <View style={styles.stack}>
              <SectionHeader title={t.registerTitle} />
              {registrable.length === 0 && !organiser ? <AppText color="textSecondary">{t.noRegistrable}</AppText> : null}
              {registrable.map((team) => (
                <Button
                  key={team.id}
                  variant="secondary"
                  label={fill(copy.tournamentRegisterTeam, { name: team.name })}
                  loading={busy}
                  onPress={() => void act(() => registerTournamentTeam(selected.id, team.id), t.saved)}
                />
              ))}
              {organiser ? (
                <Button label={copy.tournamentStart} loading={busy} onPress={() => void act(() => startTournament(selected.id), t.saved)} />
              ) : null}
            </View>
          ) : null}

          <View>
            <SectionHeader title={copy.tournamentTeamsTitle} />
            <RowGroup>
              {selected.teams.map((team) => (
                <ListRow
                  key={team.teamId}
                  singleLine
                  title={team.name}
                  subtitle={[
                    team.seed === null ? null : fill(copy.tournamentSeed, { seed: team.seed }),
                    fill(copy.tournamentRating, { rating: team.rating }),
                  ]
                    .filter((part): part is string => part !== null)
                    .join(" · ")}
                />
              ))}
            </RowGroup>
          </View>

          <StandingsView locale={locale} groups={selected.groups} activitySlug={selected.activitySlug} />

          {groupGames.length > 0 ? (
            <View>
              <SectionHeader title={copy.tournamentGroupGamesTitle} />
              <RowGroup>
                {groupGames.map((game) => (
                  <ListRow
                    key={game.id}
                    testID={`group-fixture-${game.id}`}
                    title={`${fill(copy.fixtureVersus, {
                      home: game.homeTeamName ?? copy.bracketToBeDecided,
                      away: game.awayTeamName ?? copy.bracketToBeDecided,
                    })}${game.status === "COMPLETED" ? `  ${game.homeScore}–${game.awayScore}` : ""}`}
                    subtitle={`${fill(copy.tournamentGroup, { label: game.groupLabel ?? "" })} · ${fixtureStatusLabel(copy, game)}`}
                    trailing={game.id === fixtureId ? <StatusBadge status="confirmed" locale={locale} label={t.fixtureTitle} /> : undefined}
                    onPress={() => setFixtureId(game.id)}
                  />
                ))}
              </RowGroup>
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
              key={fixture.id}
              locale={locale}
              tournament={selected}
              fixture={fixture}
              organiser={organiser}
              busy={busy}
              act={act}
              onSessionExpired={onSessionExpired}
            />
          ) : null}
        </View>
      </Screen>
    );
  }

  return (
    <Screen
      header={{ title: copy.tournamentsTitle, back: { onPress: onClose, accessibilityLabel: backLabel ?? fill(copy.ui.backTo, { parent: copy.ui.tabTeams }) } }}
      bottom="safeArea"
      keyboardAvoiding
      testID="tournaments"
    >
      <View style={styles.sections}>
        <AppText color="textSecondary">{copy.tournamentsDescription}</AppText>
        {errorBanner}

        <View>
          {tournaments === null ? (
            error ? null : <LoadingState locale={locale} rows={3} />
          ) : tournaments.length === 0 ? (
            <EmptyState title={copy.tournamentsEmpty} body={t.emptyBody} icon="tournament" />
          ) : (
            <RowGroup>
              {tournaments.map((tournament) => (
                <ListRow
                  key={tournament.id}
                  testID={`tournament-${tournament.id}`}
                  title={tournament.name}
                  subtitle={[
                    plural(locale, tournament.teamCount, { one: copy.tournamentTeamsCountOne, other: copy.tournamentTeamsCountOther }, {}, "count"),
                    fill(copy.tournamentOrganiser, { name: tournament.organiserUsername }),
                    tournament.championTeamName ? fill(copy.tournamentChampion, { name: tournament.championTeamName }) : null,
                  ]
                    .filter((part): part is string => part !== null)
                    .join(" · ")}
                  trailing={<StatusBadge status={statusBadge(tournament.status)} locale={locale} label={statusLabel(copy, tournament.status)} />}
                  onPress={() => void open(tournament.id)}
                />
              ))}
            </RowGroup>
          )}
        </View>

        {!creating ? (
          <Button variant="secondary" label={t.createRow} onPress={() => setCreating(true)} testID="tournament-create-row" />
        ) : (
        <View style={styles.stack}>
          <SectionHeader title={copy.tournamentCreateTitle} />
          {createError ? <Banner tone="error" locale={locale} message={createError} onDismiss={() => setCreateError("")} testID="tournament-create-error" /> : null}
          <TextField
            label={copy.tournamentName}
            locale={locale}
            value={name}
            onChangeText={(value) => {
              setName(value);
              if (nameError) setNameError(undefined);
            }}
            helper={t.nameHelper}
            error={nameError}
            maxLength={TOURNAMENT_NAME_MAX}
            testID="tournament-name"
          />
          {activityChoices.length > 1 ? (
            <>
              <AppText variant="label">{t.sportLabel}</AppText>
              <ChipRow
                options={activityChoices.map((activity) => ({ value: activity.slug, label: activity.name }))}
                selected={createActivity}
                onToggle={setActivitySlug}
                accessibilityLabel={t.sportLabel}
                locale={locale}
              />
            </>
          ) : null}
          <AppText variant="label">{t.formatLabel}</AppText>
          <ChipRow
            options={[
              { value: "GROUPS_KNOCKOUT" as TournamentFormat, label: copy.tournamentFormatGroups },
              { value: "KNOCKOUT" as TournamentFormat, label: copy.tournamentFormatKnockout },
            ]}
            selected={format}
            onToggle={setFormat}
            accessibilityLabel={t.formatLabel}
            locale={locale}
          />
          {format === "GROUPS_KNOCKOUT" ? (
            <>
              <AppText variant="label">{t.groupsLabel}</AppText>
              <ChipRow
                options={GROUP_COUNT_OPTIONS.map((count) => ({ value: String(count), label: fill(copy.tournamentGroupCount, { count }) }))}
                selected={String(groupCount)}
                onToggle={(value) => setGroupCount(Number(value))}
                accessibilityLabel={t.groupsLabel}
                locale={locale}
              />
              <AppText variant="label">{t.advanceLabel}</AppText>
              <ChipRow
                options={ADVANCE_OPTIONS.map((count) => ({ value: String(count), label: fill(copy.tournamentAdvancePerGroup, { count }) }))}
                selected={String(advance)}
                onToggle={(value) => setAdvance(Number(value))}
                accessibilityLabel={t.advanceLabel}
                locale={locale}
              />
            </>
          ) : null}
          <Button
            variant="secondary"
            label={copy.tournamentCreate}
            loading={busy}
            disabled={!createActivity}
            onPress={() => void create()}
            testID="tournament-create"
          />
          <Button variant="tertiary" label={copy.cancel} onPress={() => { setCreating(false); setCreateError(""); }} />
        </View>
        )}
      </View>
    </Screen>
  );
}

/**
 * What the viewer can do with one fixture: officials enter the score; the referee or organiser confirms it; the two
 * teams can dispute it once; the organiser reviews, resolves or rejects a dispute and assigns referees (found by name).
 */
function FixturePanel({
  locale,
  tournament,
  fixture,
  organiser,
  busy,
  act,
  onSessionExpired,
}: {
  locale: Locale;
  tournament: Tournament;
  fixture: TournamentFixture;
  organiser: boolean;
  busy: boolean;
  act: (action: () => Promise<unknown>, success?: string) => Promise<boolean>;
  onSessionExpired: () => void;
}) {
  const copy = getCopy(locale);
  const t = copy.tournamentUi;
  const [homeScore, setHomeScore] = useState("");
  const [awayScore, setAwayScore] = useState("");
  const [scoreError, setScoreError] = useState<string | undefined>(undefined);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | undefined>(undefined);
  const referee = fixture.viewerRoles.includes("REFEREE");
  const manager = fixture.viewerRoles.includes("HOME_MANAGER") || fixture.viewerRoles.includes("AWAY_MANAGER");
  const result = fixture.result;
  const dispute = result?.dispute ?? null;
  const canEnterScore = fixture.status === "READY" && !result && (organiser || referee || manager);
  const canResolve = organiser && dispute?.status === "UNDER_REVIEW";
  const disputeText = disputeLabel(copy, fixture);

  /** Runs a score action only when both scores are whole numbers; says what is wrong otherwise. */
  async function withScores(action: (home: number, away: number) => Promise<unknown>) {
    const home = parseScore(homeScore);
    const away = parseScore(awayScore);
    if (home === null || away === null) {
      setScoreError(t.scoreInvalid);
      return;
    }
    setScoreError(undefined);
    if (await act(() => action(home, away), t.saved)) {
      setHomeScore("");
      setAwayScore("");
    }
  }

  async function dispute_() {
    if (!reason.trim()) {
      setReasonError(t.reasonRequired);
      return;
    }
    setReasonError(undefined);
    if (await act(() => disputeFixtureResult(tournament.id, fixture.id, reason.trim()), t.saved)) setReason("");
  }

  return (
    <View style={styles.stack} testID="fixture-panel">
      <SectionHeader title={t.fixtureTitle} />
      <AppText variant="rowTitle" testID="fixture-panel-title">
        {fill(copy.fixtureVersus, {
          home: fixture.homeTeamName ?? copy.bracketToBeDecided,
          away: fixture.awayTeamName ?? copy.bracketToBeDecided,
        })}
      </AppText>
      <AppText color="textSecondary">{fixtureStatusLabel(copy, fixture)}</AppText>
      {result?.status === "VERIFIED" ? (
        <View style={styles.row}>
          <StatusBadge status="verified" locale={locale} label={copy.fixtureResultVerified} />
        </View>
      ) : null}
      {disputeText ? (
        <View style={styles.row}>
          <StatusBadge status="disputed" locale={locale} label={disputeText} />
        </View>
      ) : null}
      {result ? (
        <AppText testID="fixture-submitted-score">{fill(t.submittedScore, { home: result.homeScore, away: result.awayScore })}</AppText>
      ) : null}
      {dispute ? (
        <AppText color="textSecondary" testID="fixture-dispute-reason">{fill(t.disputeReasonLine, { reason: dispute.reason })}</AppText>
      ) : null}
      <AppText variant="caption" color="textSecondary">
        {fixture.refereeUsername ? fill(copy.teamMatchReferee, { name: fixture.refereeUsername }) : copy.teamMatchNoReferee}
      </AppText>

      {canEnterScore || canResolve ? (
        <View style={styles.stack}>
          <View style={styles.scores}>
            <View style={styles.score}>
              <TextField label={copy.fixtureHomeScore} locale={locale} value={homeScore} onChangeText={setHomeScore} keyboardType="number-pad" maxLength={3} />
            </View>
            <View style={styles.score}>
              <TextField label={copy.fixtureAwayScore} locale={locale} value={awayScore} onChangeText={setAwayScore} keyboardType="number-pad" maxLength={3} />
            </View>
          </View>
          {scoreError ? <InlineMessage tone="error" message={scoreError} testID="score-error" /> : null}
        </View>
      ) : null}
      <View style={styles.actions}>
        {canEnterScore ? (
          <Button
            label={copy.fixtureSubmitScore}
            loading={busy}
            onPress={() => void withScores((home, away) => submitFixtureResult(tournament.id, fixture.id, home, away))}
          />
        ) : null}
        {result?.status === "SUBMITTED" && (organiser || referee) ? (
          <Button label={copy.fixtureConfirm} loading={busy} onPress={() => void act(() => confirmFixtureResult(tournament.id, fixture.id), t.saved)} />
        ) : null}
        {organiser && dispute?.status === "OPEN" ? (
          <Button label={copy.fixtureReview} loading={busy} onPress={() => void act(() => reviewFixtureDispute(tournament.id, fixture.id), t.saved)} />
        ) : null}
        {canResolve ? (
          <>
            <Button
              label={copy.fixtureResolve}
              loading={busy}
              onPress={() => void withScores((home, away) => resolveFixtureDispute(tournament.id, fixture.id, home, away))}
            />
            <Button
              label={copy.fixtureReject}
              variant="secondary"
              loading={busy}
              onPress={() => void act(() => rejectFixtureDispute(tournament.id, fixture.id), t.saved)}
            />
          </>
        ) : null}
      </View>

      {result?.status === "SUBMITTED" && manager && !dispute ? (
        <View style={styles.stack}>
          <TextField
            label={copy.fixtureDisputeReason}
            locale={locale}
            value={reason}
            onChangeText={setReason}
            helper={t.reasonHelper}
            error={reasonError}
            maxLength={500}
            multiline
          />
          <Button label={copy.fixtureDispute} variant="destructiveSecondary" loading={busy} onPress={() => void dispute_()} />
        </View>
      ) : null}

      {organiser && fixture.status !== "COMPLETED" && fixture.status !== "BYE" ? (
        <PlayerPicker
          locale={locale}
          label={copy.teamMatchUi.refereeLabel}
          actionLabel={copy.teamMatchUi.assign}
          onSessionExpired={onSessionExpired}
          onPick={async (player) => {
            await act(() => assignFixtureReferee(tournament.id, fixture.id, player.id), copy.teamMatchUi.refereeAssigned);
          }}
          testID="fixture-referee-picker"
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  sections: { gap: space[6], paddingTop: space[2] },
  stack: { gap: space[3] },
  row: { flexDirection: "row" },
  scores: { flexDirection: "row", gap: space[3] },
  score: { flex: 1 },
  actions: { gap: space[2] },
});
