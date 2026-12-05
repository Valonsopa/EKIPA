import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import type { TournamentFixture } from "../api";
import { AppText, Icon, color, control, iconSize, layout, radius, space, textColor, type TextColorName } from "../theme";

type Props = {
  locale: Locale;
  fixtures: TournamentFixture[];
  /** The tournament's activity (kept for callers; the bracket uses the shared tokens). */
  activitySlug?: string;
  selectedFixtureId?: string | null;
  onSelectFixture?: (fixture: TournamentFixture) => void;
};

type Copy = ReturnType<typeof getCopy>;

/** Knockout rounds in order, each with its fixtures by slot. Group fixtures are ignored. */
export function knockoutRounds(fixtures: TournamentFixture[]): TournamentFixture[][] {
  const rounds = new Map<number, TournamentFixture[]>();
  for (const fixture of fixtures) {
    if (fixture.stage !== "KNOCKOUT") continue;
    rounds.set(fixture.round, [...(rounds.get(fixture.round) ?? []), fixture]);
  }
  return [...rounds.entries()]
    .sort(([first], [second]) => first - second)
    .map(([, games]) => [...games].sort((first, second) => first.slot - second.slot));
}

/** "Final" for the last round, "Semi-finals" for the one before, "Round n" otherwise. */
export function roundLabel(copy: Copy, round: number, totalRounds: number): string {
  if (round === totalRounds) return copy.bracketFinal;
  if (round === totalRounds - 1) return copy.bracketSemiFinal;
  return copy.bracketRound.replace("{round}", String(round));
}

export function fixtureStatusLabel(copy: Copy, fixture: TournamentFixture): string {
  if (fixture.result?.status === "DISPUTED") return copy.fixtureResultDisputed;
  if (fixture.result?.status === "SUBMITTED") {
    return copy.fixtureResultSubmitted
      .replace("{home}", String(fixture.result.homeScore))
      .replace("{away}", String(fixture.result.awayScore));
  }
  switch (fixture.status) {
    case "WAITING":
      return copy.fixtureStatusWaiting;
    case "READY":
      return copy.fixtureStatusReady;
    case "BYE":
      return copy.fixtureStatusBye;
    default:
      return copy.fixtureStatusCompleted;
  }
}

/** One spoken sentence per fixture: "Team A vs Team B, 2 – 1, winner Team A, <status>". */
function fixtureLabel(copy: Copy, fixture: TournamentFixture): string {
  const home = fixture.homeTeamName ?? copy.bracketToBeDecided;
  const away = fixture.status === "BYE" ? copy.bracketBye : (fixture.awayTeamName ?? copy.bracketToBeDecided);
  const score = fixture.status === "COMPLETED" ? `${fixture.homeScore} – ${fixture.awayScore}` : null;
  const winner = fixture.winnerTeamId === null ? null : fixture.winnerTeamId === fixture.homeTeamId ? home : away;
  return [`${home}, ${away}`, score, winner, fixtureStatusLabel(copy, fixture)].filter(Boolean).join(", ");
}

/** The knockout bracket: one column per round, byes and winners marked. Pure: renders the fixtures it is given. */
export function BracketView({ locale, fixtures, selectedFixtureId, onSelectFixture }: Props) {
  const copy = getCopy(locale);
  const rounds = knockoutRounds(fixtures);
  if (rounds.length === 0) return null;
  return (
    <View style={styles.wrapper}>
      <AppText variant="sectionLabel">{copy.bracketTitle}</AppText>
      <ScrollView horizontal contentContainerStyle={styles.rounds}>
        {rounds.map((games, index) => (
          <View key={games[0].round} style={styles.round} testID={`bracket-round-${games[0].round}`}>
            <AppText variant="dayLabel" color="textSecondary">
              {roundLabel(copy, games[0].round, rounds.length)}
            </AppText>
            {games.map((fixture) => (
              <Pressable
                key={fixture.id}
                testID={`bracket-fixture-${fixture.round}-${fixture.slot}`}
                accessibilityRole="button"
                accessibilityLabel={fixtureLabel(copy, fixture)}
                accessibilityState={{ selected: fixture.id === selectedFixtureId }}
                disabled={!onSelectFixture}
                onPress={() => onSelectFixture?.(fixture)}
                style={[
                  styles.fixture,
                  index > 0 && styles.laterRound,
                  fixture.id === selectedFixtureId && styles.selected,
                ]}
              >
                <TeamLine
                  name={fixture.homeTeamName ?? copy.bracketToBeDecided}
                  score={fixture.status === "COMPLETED" ? fixture.homeScore : null}
                  winner={fixture.winnerTeamId !== null && fixture.winnerTeamId === fixture.homeTeamId}
                  lineId={`bracket-fixture-${fixture.round}-${fixture.slot}-home`}
                />
                {fixture.status === "BYE" ? (
                  <AppText variant="caption" color="textTertiary">
                    {copy.bracketBye}
                  </AppText>
                ) : (
                  <TeamLine
                    name={fixture.awayTeamName ?? copy.bracketToBeDecided}
                    score={fixture.status === "COMPLETED" ? fixture.awayScore : null}
                    winner={fixture.winnerTeamId !== null && fixture.winnerTeamId === fixture.awayTeamId}
                      lineId={`bracket-fixture-${fixture.round}-${fixture.slot}-away`}
                  />
                )}
                <AppText variant="caption" color="textSecondary">
                  {fixtureStatusLabel(copy, fixture)}
                </AppText>
              </Pressable>
            ))}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

function TeamLine({
  name,
  score,
  winner,
  lineId,
}: {
  name: string;
  score: number | null;
  winner: boolean;
  /** Test id of the line; the winner's line is marked as selected for screen readers. */
  lineId: string;
}) {
  const tone: TextColorName = winner ? "brandStrong" : "text";
  return (
    <View style={styles.teamLine} testID={lineId} accessibilityState={{ selected: winner }}>
      {/* The winner is also marked by a check and bold type, not by colour alone. */}
      {winner ? <Icon name="check" size={iconSize.inline} color={textColor.brandStrong} /> : null}
      <AppText variant={winner ? "bodyStrong" : "body"} color={tone} numberOfLines={2} style={styles.teamName}>
        {name}
      </AppText>
      {score === null ? null : (
        <AppText variant="labelStrong" color={tone}>
          {String(score)}
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: space[2] },
  rounds: { gap: space[3], paddingBottom: space[1] },
  round: { width: layout.bracketRoundWidth, gap: space[2], justifyContent: "space-around" },
  fixture: {
    borderWidth: control.borderWidth,
    borderColor: color.divider,
    borderRadius: radius.md,
    padding: space[2],
    gap: space[1],
    backgroundColor: color.surface,
    minHeight: control.iconButton,
  },
  selected: { borderColor: color.focus, borderWidth: control.focusWidth },
  laterRound: { marginVertical: space[1] },
  teamLine: { flexDirection: "row", alignItems: "center", gap: space[1] },
  teamName: { flex: 1 },
});
