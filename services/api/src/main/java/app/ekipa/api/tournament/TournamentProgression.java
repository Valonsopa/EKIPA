package app.ekipa.api.tournament;

import app.ekipa.api.tournament.TournamentQueries.FixtureRow;
import app.ekipa.api.tournament.TournamentQueries.TournamentRow;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Writes the draw and moves a tournament forward: group fixtures, the knockout bracket with byes, completing a
 * fixture, advancing winners, building the knockout bracket from the final group tables, and crowning the champion.
 * The draw itself comes from the pure {@link Brackets} and {@link Standings}. Callers hold the tournament lock.
 */
@Component
class TournamentProgression {
    private final JdbcTemplate jdbcTemplate;
    private final TournamentQueries queries;

    TournamentProgression(JdbcTemplate jdbcTemplate, TournamentQueries queries) {
        this.jdbcTemplate = jdbcTemplate;
        this.queries = queries;
    }

    /** Seeds and groups are already stored on tournament_teams; this writes the round-robin fixtures per group. */
    @Transactional(propagation = Propagation.MANDATORY)
    void createGroupStage(UUID tournamentId, List<List<UUID>> groups, Instant now) {
        for (int g = 0; g < groups.size(); g++) {
            String label = Brackets.groupLabel(g);
            List<List<Brackets.Pairing<UUID>>> rounds = Brackets.roundRobin(groups.get(g));
            for (int r = 0; r < rounds.size(); r++) {
                int slot = 1;
                for (Brackets.Pairing<UUID> pairing : rounds.get(r)) {
                    insertFixture(tournamentId, FixtureStage.GROUP, label, r + 1, slot++,
                            pairing.home(), pairing.away(), FixtureStatus.READY, null, now);
                }
            }
        }
    }

    /**
     * Writes the whole knockout bracket for teams in seed order: the first round (byes become BYE fixtures whose
     * team advances at once) and empty WAITING fixtures for every later round.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    void createKnockout(UUID tournamentId, List<UUID> seeded, Instant now) {
        int size = Brackets.bracketSize(seeded.size());
        int rounds = Brackets.rounds(size);
        List<Brackets.Pairing<UUID>> first = Brackets.knockoutFirstRound(seeded);
        for (int round = 2; round <= rounds; round++) {
            int fixtures = size >> round;
            for (int slot = 1; slot <= fixtures; slot++) {
                insertFixture(tournamentId, FixtureStage.KNOCKOUT, null, round, slot, null, null,
                        FixtureStatus.WAITING, null, now);
            }
        }
        for (int i = 0; i < first.size(); i++) {
            Brackets.Pairing<UUID> pairing = first.get(i);
            int slot = i + 1;
            if (pairing.isBye()) {
                insertFixture(tournamentId, FixtureStage.KNOCKOUT, null, 1, slot, pairing.home(), null,
                        FixtureStatus.BYE, pairing.home(), now);
                advance(tournamentId, 1, slot, pairing.home(), now);
            } else {
                insertFixture(tournamentId, FixtureStage.KNOCKOUT, null, 1, slot, pairing.home(), pairing.away(),
                        FixtureStatus.READY, null, now);
            }
        }
        jdbcTemplate.update("UPDATE tournaments SET status = 'KNOCKOUT', updated_at = ? WHERE id = ?",
                Timestamp.from(now), tournamentId);
    }

    /**
     * Records the verified score on the fixture and moves the tournament on: a knockout winner advances (the final
     * crowns the champion); the last group game builds the knockout bracket from the group tables.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    void completeFixture(TournamentRow tournament, FixtureRow fixture, int homeScore, int awayScore, Instant now) {
        UUID winner = homeScore > awayScore ? fixture.homeTeamId()
                : awayScore > homeScore ? fixture.awayTeamId() : null;
        jdbcTemplate.update("""
                UPDATE tournament_fixtures
                SET status = 'COMPLETED', home_score = ?, away_score = ?, winner_team_id = ?, completed_at = ?,
                    updated_at = ?
                WHERE id = ?
                """, homeScore, awayScore, winner, Timestamp.from(now), Timestamp.from(now), fixture.id());
        if (fixture.stage() == FixtureStage.KNOCKOUT) {
            Integer lastRound = jdbcTemplate.queryForObject("""
                    SELECT MAX(round_number) FROM tournament_fixtures WHERE tournament_id = ? AND stage = 'KNOCKOUT'
                    """, Integer.class, tournament.id());
            if (lastRound != null && fixture.round() == lastRound) {
                jdbcTemplate.update("""
                        UPDATE tournaments SET status = 'COMPLETED', champion_team_id = ?, updated_at = ? WHERE id = ?
                        """, winner, Timestamp.from(now), tournament.id());
            } else {
                advance(tournament.id(), fixture.round(), fixture.slot(), winner, now);
            }
            return;
        }
        Integer open = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM tournament_fixtures
                WHERE tournament_id = ? AND stage = 'GROUP' AND status <> 'COMPLETED'
                """, Integer.class, tournament.id());
        if (open != null && open == 0) {
            Map<String, List<Standings.Row>> tables = groupTables(tournament.id());
            List<List<UUID>> ordered = new ArrayList<>();
            for (List<Standings.Row> table : tables.values()) {
                ordered.add(table.stream().map(Standings.Row::teamId).toList());
            }
            createKnockout(tournament.id(), Brackets.knockoutQualifiers(ordered, tournament.advancePerGroup()), now);
        }
    }

    /** Group tables by label (A, B, ...), from the group fixtures completed so far. */
    Map<String, List<Standings.Row>> groupTables(UUID tournamentId) {
        Map<String, List<Standings.Entrant>> entrants = new LinkedHashMap<>();
        jdbcTemplate.query("""
                SELECT team_id, seed, group_label FROM tournament_teams
                WHERE tournament_id = ? AND group_label IS NOT NULL
                ORDER BY group_label, seed
                """, rs -> {
            entrants.computeIfAbsent(rs.getString("group_label"), label -> new ArrayList<>())
                    .add(new Standings.Entrant(rs.getObject("team_id", UUID.class), rs.getInt("seed")));
        }, tournamentId);
        Map<String, List<Standings.Game>> games = new LinkedHashMap<>();
        for (FixtureRow fixture : queries.fixtures(tournamentId)) {
            if (fixture.stage() == FixtureStage.GROUP && fixture.status() == FixtureStatus.COMPLETED) {
                games.computeIfAbsent(fixture.groupLabel(), label -> new ArrayList<>()).add(new Standings.Game(
                        fixture.homeTeamId(), fixture.awayTeamId(), fixture.homeScore(), fixture.awayScore()));
            }
        }
        Map<String, List<Standings.Row>> tables = new LinkedHashMap<>();
        for (Map.Entry<String, List<Standings.Entrant>> group : entrants.entrySet()) {
            tables.put(group.getKey(), Standings.table(group.getValue(), games.getOrDefault(group.getKey(), List.of())));
        }
        return tables;
    }

    /** Puts the winner of (round, slot) into the next round; the fixture becomes READY once both teams are known. */
    private void advance(UUID tournamentId, int round, int slot, UUID winner, Instant now) {
        String side = Brackets.advancesAsHome(slot) ? "home_team_id" : "away_team_id";
        int nextSlot = Brackets.nextSlot(slot);
        int updated = jdbcTemplate.update(
                "UPDATE tournament_fixtures SET " + side + " = ?, updated_at = ?"
                        + " WHERE tournament_id = ? AND stage = 'KNOCKOUT' AND round_number = ? AND slot = ?",
                winner, Timestamp.from(now), tournamentId, round + 1, nextSlot);
        if (updated != 1) {
            throw new IllegalStateException("Next knockout fixture missing for round " + (round + 1));
        }
        jdbcTemplate.update("""
                UPDATE tournament_fixtures SET status = 'READY', updated_at = ?
                WHERE tournament_id = ? AND stage = 'KNOCKOUT' AND round_number = ? AND slot = ?
                  AND status = 'WAITING' AND home_team_id IS NOT NULL AND away_team_id IS NOT NULL
                """, Timestamp.from(now), tournamentId, round + 1, nextSlot);
    }

    private void insertFixture(UUID tournamentId, FixtureStage stage, String groupLabel, int round, int slot,
            UUID home, UUID away, FixtureStatus status, UUID winner, Instant now) {
        jdbcTemplate.update("""
                INSERT INTO tournament_fixtures
                    (id, tournament_id, stage, group_label, round_number, slot, home_team_id, away_team_id,
                     status, winner_team_id, completed_at, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, UUID.randomUUID(), tournamentId, stage.name(), groupLabel, round, slot, home, away,
                status.name(), winner, status == FixtureStatus.BYE ? Timestamp.from(now) : null,
                Timestamp.from(now), Timestamp.from(now));
    }
}
