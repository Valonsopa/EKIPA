package app.ekipa.api.tournament;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

/** The pure draw functions, table by table (AC-16): seeding, byes, round robins and advancement. */
class BracketsTest {
    private static List<Integer> seeds(int count) {
        return IntStream.rangeClosed(1, count).boxed().toList();
    }

    private static String pairs(List<Brackets.Pairing<Integer>> pairings) {
        return String.join(" ", pairings.stream()
                .map(p -> p.home() + "-" + (p.isBye() ? "bye" : p.away()))
                .toList());
    }

    @ParameterizedTest(name = "bracket of {0}")
    @CsvSource(delimiter = '|', value = {
            "2  | 1 2",
            "4  | 1 4 2 3",
            "8  | 1 8 4 5 2 7 3 6",
            "16 | 1 16 8 9 4 13 5 12 2 15 7 10 3 14 6 11"
    })
    void seedOrderKeepsTheBestSeedsApartUntilTheLastRounds(int size, String expected) {
        assertThat(Brackets.seedOrder(size).stream().map(String::valueOf).toList())
                .containsExactly(expected.split(" "));
    }

    @ParameterizedTest(name = "{0} teams")
    @CsvSource(delimiter = '|', value = {
            // teams | bracket size | first round (bye = the seed advances without playing)
            "2 | 2 | 1-2",
            "3 | 4 | 1-bye 2-3",
            "4 | 4 | 1-4 2-3",
            "5 | 8 | 1-bye 4-5 2-bye 3-bye",
            "6 | 8 | 1-bye 4-5 2-bye 3-6",
            "7 | 8 | 1-bye 4-5 2-7 3-6",
            "8 | 8 | 1-8 4-5 2-7 3-6",
            "9 | 16 | 1-bye 8-9 4-bye 5-bye 2-bye 7-bye 3-bye 6-bye"
    })
    void firstKnockoutRoundGivesByesToTheBestSeeds(int teams, int size, String expected) {
        assertThat(Brackets.bracketSize(teams)).isEqualTo(size);
        List<Brackets.Pairing<Integer>> round = Brackets.knockoutFirstRound(seeds(teams));
        assertThat(round).hasSize(size / 2);
        assertThat(pairs(round)).isEqualTo(expected);
        assertThat(round.stream().filter(Brackets.Pairing::isBye).count()).isEqualTo(size - teams);
    }

    @ParameterizedTest(name = "{0} teams in {1} groups")
    @CsvSource(delimiter = '|', value = {
            // teams | groups | groups after snake seeding
            "8 | 2 | 1 4 5 8 / 2 3 6 7",
            "6 | 2 | 1 4 5 / 2 3 6",
            "7 | 3 | 1 6 7 / 2 5 / 3 4",
            "4 | 1 | 1 2 3 4",
            "8 | 4 | 1 8 / 2 7 / 3 6 / 4 5"
    })
    void snakeSeedingSpreadsTheSeedsOverTheGroups(int teams, int groups, String expected) {
        List<List<Integer>> drawn = Brackets.snakeGroups(seeds(teams), groups);
        String actual = String.join(" / ", drawn.stream()
                .map(group -> String.join(" ", group.stream().map(String::valueOf).toList()))
                .toList());
        assertThat(actual).isEqualTo(expected);
    }

    @ParameterizedTest(name = "{0} teams")
    @ValueSource(ints = {2, 3, 4, 5, 6, 7, 8})
    void roundRobinPlaysEveryPairingOnceAndRestsEachTeamOnceWhenOdd(int teams) {
        List<List<Brackets.Pairing<Integer>>> rounds = Brackets.roundRobin(seeds(teams));
        assertThat(rounds).hasSize(teams % 2 == 0 ? teams - 1 : teams);
        Set<String> played = new HashSet<>();
        int[] rests = new int[teams + 1];
        for (List<Brackets.Pairing<Integer>> round : rounds) {
            Set<Integer> busy = new HashSet<>();
            for (Brackets.Pairing<Integer> pairing : round) {
                assertThat(pairing.isBye()).isFalse();
                assertThat(busy.add(pairing.home())).as("a team plays twice in one round").isTrue();
                assertThat(busy.add(pairing.away())).as("a team plays twice in one round").isTrue();
                int low = Math.min(pairing.home(), pairing.away());
                int high = Math.max(pairing.home(), pairing.away());
                assertThat(played.add(low + "-" + high)).as("pairing played twice").isTrue();
            }
            for (int team = 1; team <= teams; team++) {
                if (!busy.contains(team)) {
                    rests[team]++;
                }
            }
        }
        assertThat(played).hasSize(teams * (teams - 1) / 2);
        for (int team = 1; team <= teams; team++) {
            assertThat(rests[team]).isEqualTo(teams % 2 == 0 ? 0 : 1);
        }
    }

    @Test
    void roundRobinIsTheSameEveryTime() {
        assertThat(Brackets.roundRobin(seeds(5))).isEqualTo(Brackets.roundRobin(seeds(5)));
        assertThat(Brackets.roundRobin(seeds(4)).get(0).stream().map(p -> p.home() + "-" + p.away()).toList())
                .containsExactly("1-4", "2-3");
    }

    @ParameterizedTest(name = "{0}")
    @CsvSource(delimiter = '|', value = {
            // group tables (best first) | advance per group | knockout seeds | first round
            "A1 A2 A3 / B1 B2 B3 | 2 | A1 B1 A2 B2 | A1-B2 B1-A2",
            "A1 A2 A3 / B1 B2 B3 | 1 | A1 B1 | A1-B1",
            "A1 A2 / B1 B2 / C1 C2 / D1 D2 | 2 | A1 B1 C1 D1 A2 B2 C2 D2 | A1-D2 D1-A2 B1-C2 C1-B2",
            "A1 A2 A3 / B1 B2 B3 / C1 C2 C3 | 1 | A1 B1 C1 | A1-bye B1-C1"
    })
    void groupWinnersAreSeededAheadOfRunnersUpAndMeetAnotherGroup(
            String tables, int advance, String expectedSeeds, String expectedRound) {
        List<List<String>> groups = new ArrayList<>();
        for (String group : tables.split(" / ")) {
            groups.add(Arrays.asList(group.split(" ")));
        }
        List<String> qualifiers = Brackets.knockoutQualifiers(groups, advance);
        assertThat(String.join(" ", qualifiers)).isEqualTo(expectedSeeds);
        String round = String.join(" ", Brackets.knockoutFirstRound(qualifiers).stream()
                .map(p -> p.home() + "-" + (p.isBye() ? "bye" : p.away()))
                .toList());
        assertThat(round).isEqualTo(expectedRound);
    }

    @ParameterizedTest(name = "slot {0}")
    @CsvSource({"1, 1, true", "2, 1, false", "3, 2, true", "4, 2, false", "7, 4, true", "8, 4, false"})
    void winnersAdvanceToTheNextRound(int slot, int nextSlot, boolean home) {
        assertThat(Brackets.nextSlot(slot)).isEqualTo(nextSlot);
        assertThat(Brackets.advancesAsHome(slot)).isEqualTo(home);
    }

    @Test
    void invalidDrawsAreRefused() {
        assertThat(Brackets.rounds(8)).isEqualTo(3);
        assertThat(Brackets.groupLabel(2)).isEqualTo("C");
        assertThatThrownBy(() -> Brackets.seedOrder(6)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> Brackets.knockoutFirstRound(List.of(1))).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> Brackets.snakeGroups(seeds(4), 0)).isInstanceOf(IllegalArgumentException.class);
    }
}
