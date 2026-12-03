import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import type { TournamentFixture } from "../api";
import { getSportTheme } from "../theme/sportTheme";

type Props = {
  locale: Locale;
  fixtures: TournamentFixture[];
  /** The tournament's activity, for the sport accent colour. */
  activitySlug: string;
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

/** The knockout bracket: one column per round, byes and winners marked. Pure: renders the fixtures it is given. */
export function BracketView({ locale, fixtures, activitySlug, selectedFixtureId, onSelectFixture }: Props) {
  const copy = getCopy(locale);
  const accent = getSportTheme(activitySlug).accent;
  const rounds = knockoutRounds(fixtures);
  if (rounds.length === 0) return null;
  return (
    <View style={styles.wrapper}>
      <Text style={styles.heading}>{copy.bracketTitle}</Text>
      <ScrollView horizontal contentContainerStyle={styles.rounds}>
        {rounds.map((games, index) => (
          <View key={games[0].round} style={styles.round} testID={`bracket-round-${games[0].round}`}>
            <Text style={[styles.roundTitle, { color: accent }]}>{roundLabel(copy, games[0].round, rounds.length)}</Text>
            {games.map((fixture) => (
              <Pressable
                key={fixture.id}
                testID={`bracket-fixture-${fixture.round}-${fixture.slot}`}
                accessibilityRole="button"
                accessibilityState={{ selected: fixture.id === selectedFixtureId }}
                disabled={!onSelectFixture}
                onPress={() => onSelectFixture?.(fixture)}
                style={[
                  styles.fixture,
                  index > 0 && styles.laterRound,
                  fixture.id === selectedFixtureId && { borderColor: accent },
                ]}
              >
                <TeamLine
                  name={fixture.homeTeamName ?? copy.bracketToBeDecided}
                  score={fixture.status === "COMPLETED" ? fixture.homeScore : null}
                  winner={fixture.winnerTeamId !== null && fixture.winnerTeamId === fixture.homeTeamId}
                  accent={accent}
                  lineId={`bracket-fixture-${fixture.round}-${fixture.slot}-home`}
                />
                {fixture.status === "BYE" ? (
                  <Text style={styles.bye}>{copy.bracketBye}</Text>
                ) : (
                  <TeamLine
                    name={fixture.awayTeamName ?? copy.bracketToBeDecided}
                    score={fixture.status === "COMPLETED" ? fixture.awayScore : null}
                    winner={fixture.winnerTeamId !== null && fixture.winnerTeamId === fixture.awayTeamId}
                    accent={accent}
                    lineId={`bracket-fixture-${fixture.round}-${fixture.slot}-away`}
                  />
                )}
                <Text style={styles.status}>{fixtureStatusLabel(copy, fixture)}</Text>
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
  accent,
  lineId,
}: {
  name: string;
  score: number | null;
  winner: boolean;
  accent: string;
  /** Test id of the line; the winner's line is marked as selected for screen readers. */
  lineId: string;
}) {
  return (
    <View style={styles.teamLine} testID={lineId} accessibilityState={{ selected: winner }}>
      <Text style={[styles.teamName, winner && { color: accent }]} numberOfLines={1}>
        {name}
      </Text>
      {score === null ? null : <Text style={[styles.score, winner && { color: accent }]}>{score}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: 8 },
  heading: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  rounds: { gap: 12, paddingBottom: 4 },
  round: { width: 190, gap: 10, justifyContent: "space-around" },
  roundTitle: { fontWeight: "800", textTransform: "uppercase", fontSize: 12 },
  fixture: { borderWidth: 1, borderColor: "#344153", borderRadius: 12, padding: 10, gap: 4, backgroundColor: "#111827" },
  laterRound: { marginVertical: 6 },
  teamLine: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  teamName: { color: "#E5E7EB", fontWeight: "700", flexShrink: 1 },
  score: { color: "#E5E7EB", fontWeight: "800" },
  bye: { color: "#9CA3AF", fontStyle: "italic" },
  status: { color: "#9CA3AF", fontSize: 12 },
});
