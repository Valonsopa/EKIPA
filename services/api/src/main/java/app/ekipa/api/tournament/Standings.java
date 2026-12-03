package app.ekipa.api.tournament;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Group tables (AC-16). Pure: the same games always give the same table.
 *
 * <p>A win is worth {@value #WIN_POINTS} points, a draw {@value #DRAW_POINTS}, a loss 0. Teams level on points are
 * ordered by, in turn: points in the games between the tied teams only (head-to-head), goal difference in those
 * games, overall goal difference, overall goals scored, and finally the better (lower) seed, so there is never an
 * unresolved tie.
 */
public final class Standings {
    /** PROPOSED: points for a win and a draw. */
    public static final int WIN_POINTS = 3;
    public static final int DRAW_POINTS = 1;

    private Standings() {
    }

    /** A team in the table and its tournament seed (1 is best). */
    public record Entrant(UUID teamId, int seed) {}

    /** A completed game. */
    public record Game(UUID homeTeamId, UUID awayTeamId, int homeScore, int awayScore) {}

    public record Row(
            int position,
            UUID teamId,
            int seed,
            int played,
            int won,
            int drawn,
            int lost,
            int goalsFor,
            int goalsAgainst,
            int points) {
        public int goalDifference() {
            return goalsFor - goalsAgainst;
        }
    }

    public static List<Row> table(List<Entrant> entrants, List<Game> games) {
        Map<UUID, Tally> overall = tally(entrants, games);
        Map<UUID, Entrant> byId = new HashMap<>();
        for (Entrant entrant : entrants) {
            byId.put(entrant.teamId(), entrant);
        }

        List<Entrant> ordered = new ArrayList<>(entrants);
        ordered.sort(Comparator.comparingInt((Entrant e) -> -overall.get(e.teamId()).points)
                .thenComparingInt(Entrant::seed));

        List<Entrant> result = new ArrayList<>();
        int i = 0;
        while (i < ordered.size()) {
            int points = overall.get(ordered.get(i).teamId()).points;
            int j = i;
            while (j < ordered.size() && overall.get(ordered.get(j).teamId()).points == points) {
                j++;
            }
            List<Entrant> tied = new ArrayList<>(ordered.subList(i, j));
            if (tied.size() > 1) {
                Set<UUID> tiedIds = new HashSet<>();
                tied.forEach(entrant -> tiedIds.add(entrant.teamId()));
                List<Game> between = games.stream()
                        .filter(game -> tiedIds.contains(game.homeTeamId()) && tiedIds.contains(game.awayTeamId()))
                        .toList();
                Map<UUID, Tally> headToHead = tally(tied, between);
                tied.sort(Comparator
                        .comparingInt((Entrant e) -> -headToHead.get(e.teamId()).points)
                        .thenComparingInt(e -> -headToHead.get(e.teamId()).goalDifference())
                        .thenComparingInt(e -> -overall.get(e.teamId()).goalDifference())
                        .thenComparingInt(e -> -overall.get(e.teamId()).goalsFor)
                        .thenComparingInt(Entrant::seed));
            }
            result.addAll(tied);
            i = j;
        }

        List<Row> rows = new ArrayList<>(result.size());
        for (int position = 0; position < result.size(); position++) {
            Entrant entrant = result.get(position);
            Tally t = overall.get(entrant.teamId());
            rows.add(new Row(position + 1, entrant.teamId(), byId.get(entrant.teamId()).seed(),
                    t.played, t.won, t.drawn, t.lost, t.goalsFor, t.goalsAgainst, t.points));
        }
        return rows;
    }

    private static Map<UUID, Tally> tally(List<Entrant> entrants, List<Game> games) {
        Map<UUID, Tally> tallies = new LinkedHashMap<>();
        for (Entrant entrant : entrants) {
            tallies.put(entrant.teamId(), new Tally());
        }
        for (Game game : games) {
            Tally home = tallies.get(game.homeTeamId());
            Tally away = tallies.get(game.awayTeamId());
            if (home == null || away == null) {
                continue;
            }
            home.add(game.homeScore(), game.awayScore());
            away.add(game.awayScore(), game.homeScore());
        }
        return tallies;
    }

    private static final class Tally {
        int played;
        int won;
        int drawn;
        int lost;
        int goalsFor;
        int goalsAgainst;
        int points;

        void add(int scored, int conceded) {
            played++;
            goalsFor += scored;
            goalsAgainst += conceded;
            if (scored > conceded) {
                won++;
                points += WIN_POINTS;
            } else if (scored == conceded) {
                drawn++;
                points += DRAW_POINTS;
            } else {
                lost++;
            }
        }

        int goalDifference() {
            return goalsFor - goalsAgainst;
        }
    }
}
