package app.ekipa.api.tournament;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/**
 * Group tables and tie-breakers (AC-16), table-driven. Teams are named by letter; the seed of each team is given,
 * and games are written as {@code HOME-AWAY score-score}.
 */
class StandingsTest {
    @ParameterizedTest(name = "{0}")
    @CsvSource(delimiter = '|', value = {
            // case | seeds | games | expected order | expected points in that order
            "points decide | A1 B2 C3 | A-B 2-0, A-C 1-1, B-C 1-0 | A B C | 4 3 1",
            "head-to-head beats goal difference | B1 A2 C3 D4 | A-B 1-0, C-A 1-0, A-D 1-0, B-C 3-0, B-D 3-0, D-C 1-0"
                    + " | A B D C | 6 6 3 3",
            "three-way tie: head-to-head goal difference | A1 B2 C3 | A-B 1-0, B-C 5-0, C-A 1-0 | B A C | 3 3 3",
            "three-way tie: overall goals scored | A1 B2 C3 D4 | A-B 2-1, B-C 2-1, C-A 2-1, A-D 3-3, B-D 1-1, C-D 2-2"
                    + " | A C B D | 4 4 4 3",
            "everything level: seed decides | C3 A1 B2 | A-B 0-0, B-C 0-0, C-A 0-0 | A B C | 2 2 2",
            "no games yet: seed order | B2 C3 A1 | | A B C | 0 0 0"
    })
    void tableOrderAndTieBreakers(String name, String seeds, String games, String order, String points) {
        Map<String, UUID> ids = new HashMap<>();
        Map<UUID, String> names = new HashMap<>();
        List<Standings.Entrant> entrants = new ArrayList<>();
        for (String entry : seeds.split(" ")) {
            String team = entry.substring(0, 1);
            UUID id = UUID.nameUUIDFromBytes(team.getBytes());
            ids.put(team, id);
            names.put(id, team);
            entrants.add(new Standings.Entrant(id, Integer.parseInt(entry.substring(1))));
        }
        List<Standings.Game> played = new ArrayList<>();
        if (games != null && !games.isBlank()) {
            for (String game : games.split(",")) {
                String[] parts = game.trim().split(" ");
                String[] teams = parts[0].split("-");
                String[] score = parts[1].split("-");
                played.add(new Standings.Game(ids.get(teams[0]), ids.get(teams[1]),
                        Integer.parseInt(score[0]), Integer.parseInt(score[1])));
            }
        }

        List<Standings.Row> table = Standings.table(entrants, played);

        assertThat(String.join(" ", table.stream().map(row -> names.get(row.teamId())).toList())).isEqualTo(order);
        assertThat(String.join(" ", table.stream().map(row -> String.valueOf(row.points())).toList()))
                .isEqualTo(points);
        for (int i = 0; i < table.size(); i++) {
            assertThat(table.get(i).position()).isEqualTo(i + 1);
        }
        // The same games in another order give the same table.
        List<Standings.Game> reversed = new ArrayList<>(played);
        java.util.Collections.reverse(reversed);
        List<Standings.Entrant> shuffled = new ArrayList<>(entrants);
        java.util.Collections.reverse(shuffled);
        assertThat(Standings.table(shuffled, reversed)).isEqualTo(table);
    }

    @org.junit.jupiter.api.Test
    void rowsCountGamesGoalsAndPoints() {
        UUID a = UUID.randomUUID();
        UUID b = UUID.randomUUID();
        List<Standings.Row> table = Standings.table(
                List.of(new Standings.Entrant(a, 1), new Standings.Entrant(b, 2)),
                List.of(new Standings.Game(a, b, 3, 1), new Standings.Game(b, a, 2, 2)));
        Standings.Row first = table.get(0);
        assertThat(first.teamId()).isEqualTo(a);
        assertThat(List.of(first.played(), first.won(), first.drawn(), first.lost(), first.goalsFor(),
                first.goalsAgainst(), first.goalDifference(), first.points())).containsExactly(2, 1, 1, 0, 5, 3, 2, 4);
        Standings.Row second = table.get(1);
        assertThat(List.of(second.played(), second.won(), second.drawn(), second.lost(), second.points()))
                .containsExactly(2, 0, 1, 1, 1);
    }
}
