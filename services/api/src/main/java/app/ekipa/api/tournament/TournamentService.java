package app.ekipa.api.tournament;

import app.ekipa.api.block.BlockService;
import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import app.ekipa.api.rating.EloRating;
import app.ekipa.api.rating.RatingService;
import app.ekipa.api.rating.SubjectType;
import app.ekipa.api.tournament.TournamentQueries.FixtureRow;
import app.ekipa.api.tournament.TournamentQueries.TournamentRow;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/**
 * Tournaments (AC-16, AC-17): create, register teams, start (seeding and the draw), assign referees and read the
 * bracket and standings. Results and disputes are in {@link FixtureResultService}.
 */
@Service
public class TournamentService {
    /** PROPOSED: the most teams one tournament takes. */
    static final int MAX_TEAMS = 64;

    private final JdbcTemplate jdbcTemplate;
    private final TournamentQueries queries;
    private final TournamentProgression progression;
    private final RatingService ratingService;
    private final BlockService blockService;
    private final Clock clock;

    public TournamentService(
            JdbcTemplate jdbcTemplate,
            TournamentQueries queries,
            TournamentProgression progression,
            RatingService ratingService,
            BlockService blockService,
            Clock clock) {
        this.jdbcTemplate = jdbcTemplate;
        this.queries = queries;
        this.progression = progression;
        this.ratingService = ratingService;
        this.blockService = blockService;
        this.clock = clock;
    }

    @Transactional
    public TournamentResponse create(UUID userId, TournamentCreateRequest request) {
        Integer activity = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM activities WHERE slug = ?", Integer.class, request.activitySlug());
        if (activity == null || activity == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Activity not found");
        }
        boolean groups = request.format() == TournamentFormat.GROUPS_KNOCKOUT;
        if (groups && (request.groupCount() == null || request.advancePerGroup() == null
                || request.groupCount() * request.advancePerGroup() < 2)) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.TOURNAMENT_SETUP_INVALID);
        }
        Instant now = clock.instant();
        UUID id = UUID.randomUUID();
        jdbcTemplate.update("""
                INSERT INTO tournaments
                    (id, activity_slug, organiser_user_id, name, bracket_format, group_count, advance_per_group,
                     status, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, 'REGISTRATION', ?, ?)
                """, id, request.activitySlug(), userId, request.name().trim(), request.format().name(),
                groups ? request.groupCount() : 0, groups ? request.advancePerGroup() : 0,
                Timestamp.from(now), Timestamp.from(now));
        return view(userId, id);
    }

    @Transactional(readOnly = true)
    public List<TournamentSummaryResponse> list(UUID viewerId, String activitySlug) {
        String filter = activitySlug == null || activitySlug.isBlank() ? "" : " AND t.activity_slug = ?";
        List<Object> arguments = new ArrayList<>(List.of(viewerId, viewerId));
        if (!filter.isEmpty()) {
            arguments.add(activitySlug);
        }
        return jdbcTemplate.query(BlockService.sql("""
                SELECT t.id, t.activity_slug, t.name, t.bracket_format, t.status, t.organiser_user_id,
                       p.username AS organiser_username, champion.name AS champion_name, t.created_at,
                       (SELECT COUNT(*) FROM tournament_teams tt WHERE tt.tournament_id = t.id) AS team_count
                FROM tournaments t
                JOIN player_profiles p ON p.user_id = t.organiser_user_id
                LEFT JOIN official_teams champion ON champion.id = t.champion_team_id
                WHERE NOT_BLOCKED(?, t.organiser_user_id)""" + filter + """

                ORDER BY CASE WHEN t.status = 'COMPLETED' THEN 1 ELSE 0 END, t.created_at DESC, t.id
                LIMIT 50
                """), (rs, row) -> new TournamentSummaryResponse(
                rs.getObject("id", UUID.class),
                rs.getString("activity_slug"),
                rs.getString("name"),
                TournamentFormat.valueOf(rs.getString("bracket_format")),
                TournamentStatus.valueOf(rs.getString("status")),
                rs.getInt("team_count"),
                rs.getObject("organiser_user_id", UUID.class),
                rs.getString("organiser_username"),
                rs.getString("champion_name"),
                rs.getTimestamp("created_at").toInstant()), arguments.toArray());
    }

    @Transactional(readOnly = true)
    public TournamentResponse get(UUID viewerId, UUID tournamentId) {
        queries.visible(viewerId, tournamentId, false);
        return view(viewerId, tournamentId);
    }

    /** An owner or captain registers their team while registration is open. Registering twice changes nothing. */
    @Transactional
    public TournamentResponse register(UUID userId, UUID tournamentId, UUID teamId) {
        TournamentRow tournament = queries.visible(userId, tournamentId, true);
        if (tournament.status() != TournamentStatus.REGISTRATION) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.TOURNAMENT_NOT_OPEN);
        }
        record Team(String activitySlug, UUID ownerId) {}
        Team team = jdbcTemplate.query("""
                SELECT activity_slug, owner_user_id FROM official_teams
                WHERE id = ? AND status IN ('PENDING', 'ACTIVE')
                """, (rs, row) -> new Team(rs.getString("activity_slug"), rs.getObject("owner_user_id", UUID.class)),
                teamId).stream().findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Official team not found"));
        if (!queries.isManager(teamId, userId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only team owners and captains can register");
        }
        if (blockService.isBlocked(team.ownerId(), tournament.organiserId())) {
            throw TournamentQueries.notFound();
        }
        if (!team.activitySlug().equals(tournament.activitySlug())) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Team plays another activity");
        }
        Integer registered = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM tournament_teams WHERE tournament_id = ? AND team_id = ?
                """, Integer.class, tournamentId, teamId);
        if (registered != null && registered > 0) {
            return view(userId, tournamentId);
        }
        Integer teams = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM tournament_teams WHERE tournament_id = ?", Integer.class, tournamentId);
        if (teams != null && teams >= MAX_TEAMS) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.TOURNAMENT_SETUP_INVALID);
        }
        jdbcTemplate.update("""
                INSERT INTO tournament_teams (tournament_id, team_id, registered_by_user_id, registered_at)
                VALUES (?, ?, ?, ?)
                """, tournamentId, teamId, userId, Timestamp.from(clock.instant()));
        return view(userId, tournamentId);
    }

    /**
     * The organiser closes registration and makes the draw. Seeds follow the teams' current season ratings (highest
     * first), then registration order. GROUPS_KNOCKOUT snake-seeds the groups and writes a round robin per group;
     * KNOCKOUT writes the bracket with byes for the best seeds.
     */
    @Transactional
    public TournamentResponse start(UUID userId, UUID tournamentId) {
        TournamentRow tournament = queries.visible(userId, tournamentId, true);
        requireOrganiser(tournament, userId);
        if (tournament.status() != TournamentStatus.REGISTRATION) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.TOURNAMENT_NOT_OPEN);
        }
        record Registered(UUID teamId, long sequence) {}
        List<Registered> registered = jdbcTemplate.query("""
                SELECT team_id, registration_seq FROM tournament_teams WHERE tournament_id = ?
                ORDER BY registration_seq
                """, (rs, row) -> new Registered(rs.getObject("team_id", UUID.class), rs.getLong("registration_seq")),
                tournamentId);
        int teams = registered.size();
        boolean groups = tournament.format() == TournamentFormat.GROUPS_KNOCKOUT;
        boolean valid = groups
                ? teams >= 2 * tournament.groupCount() && tournament.advancePerGroup() < teams / tournament.groupCount()
                : teams >= 2;
        if (!valid) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.TOURNAMENT_SETUP_INVALID);
        }
        Map<UUID, Integer> ratings = teamRatings(tournament.activitySlug(),
                registered.stream().map(Registered::teamId).toList());
        List<UUID> seeded = registered.stream()
                .sorted(Comparator.comparingInt((Registered r) -> -ratings.get(r.teamId()))
                        .thenComparingLong(Registered::sequence))
                .map(Registered::teamId)
                .toList();
        Instant now = clock.instant();
        Map<UUID, String> groupOf = new HashMap<>();
        List<List<UUID>> drawnGroups = groups ? Brackets.snakeGroups(seeded, tournament.groupCount()) : List.of();
        for (int g = 0; g < drawnGroups.size(); g++) {
            for (UUID team : drawnGroups.get(g)) {
                groupOf.put(team, Brackets.groupLabel(g));
            }
        }
        for (int i = 0; i < seeded.size(); i++) {
            jdbcTemplate.update("""
                    UPDATE tournament_teams SET seed = ?, group_label = ? WHERE tournament_id = ? AND team_id = ?
                    """, i + 1, groupOf.get(seeded.get(i)), tournamentId, seeded.get(i));
        }
        if (groups) {
            progression.createGroupStage(tournamentId, drawnGroups, now);
            jdbcTemplate.update("UPDATE tournaments SET status = 'GROUP_STAGE', updated_at = ? WHERE id = ?",
                    Timestamp.from(now), tournamentId);
        } else {
            progression.createKnockout(tournamentId, seeded, now);
        }
        return view(userId, tournamentId);
    }

    /** The organiser assigns a referee who plays for neither team of the fixture (AC-17). */
    @Transactional
    public FixtureResponse assignReferee(UUID userId, UUID tournamentId, UUID fixtureId, UUID refereeId) {
        TournamentRow tournament = queries.visible(userId, tournamentId, true);
        requireOrganiser(tournament, userId);
        FixtureRow fixture = queries.fixture(tournamentId, fixtureId);
        if (fixture.status() == FixtureStatus.COMPLETED || fixture.status() == FixtureStatus.BYE) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.FIXTURE_NOT_READY);
        }
        Integer verified = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM users WHERE id = ? AND email_verified = TRUE", Integer.class, refereeId);
        if (verified == null || verified == 0 || blockService.isBlocked(refereeId, userId)
                || blockedWithOwner(refereeId, fixture.homeTeamId())
                || blockedWithOwner(refereeId, fixture.awayTeamId())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found");
        }
        if (queries.isMember(fixture.homeTeamId(), refereeId) || queries.isMember(fixture.awayTeamId(), refereeId)) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.REFEREE_CONFLICT);
        }
        jdbcTemplate.update("UPDATE tournament_fixtures SET referee_user_id = ?, updated_at = ? WHERE id = ?",
                refereeId, Timestamp.from(clock.instant()), fixtureId);
        return fixtureView(userId, tournamentId, fixtureId);
    }

    private boolean blockedWithOwner(UUID userId, UUID teamId) {
        if (teamId == null) {
            return false;
        }
        List<UUID> owner = jdbcTemplate.queryForList(
                "SELECT owner_user_id FROM official_teams WHERE id = ?", UUID.class, teamId);
        return !owner.isEmpty() && blockService.isBlocked(userId, owner.get(0));
    }

    static void requireOrganiser(TournamentRow tournament, UUID userId) {
        if (!tournament.organiserId().equals(userId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.TOURNAMENT_ORGANISER_ONLY);
        }
    }

    FixtureResponse fixtureView(UUID viewerId, UUID tournamentId, UUID fixtureId) {
        return view(viewerId, tournamentId).fixtures().stream()
                .filter(fixture -> fixture.id().equals(fixtureId))
                .findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Fixture not found"));
    }

    TournamentResponse view(UUID viewerId, UUID tournamentId) {
        record Header(TournamentRow row, String organiserUsername, UUID championId, String championName,
                Instant createdAt) {}
        Header header = jdbcTemplate.queryForObject("""
                SELECT t.*, p.username AS organiser_username, champion.name AS champion_name
                FROM tournaments t
                JOIN player_profiles p ON p.user_id = t.organiser_user_id
                LEFT JOIN official_teams champion ON champion.id = t.champion_team_id
                WHERE t.id = ?
                """, (rs, row) -> new Header(
                new TournamentRow(
                        rs.getObject("id", UUID.class),
                        rs.getString("activity_slug"),
                        rs.getObject("organiser_user_id", UUID.class),
                        rs.getString("name"),
                        TournamentFormat.valueOf(rs.getString("bracket_format")),
                        rs.getInt("group_count"),
                        rs.getInt("advance_per_group"),
                        TournamentStatus.valueOf(rs.getString("status"))),
                rs.getString("organiser_username"),
                rs.getObject("champion_team_id", UUID.class),
                rs.getString("champion_name"),
                rs.getTimestamp("created_at").toInstant()), tournamentId);
        TournamentRow tournament = header.row();

        record TeamInfo(UUID id, String name, Integer seed, String groupLabel) {}
        List<TeamInfo> teamInfos = jdbcTemplate.query("""
                SELECT tt.team_id, t.name, tt.seed, tt.group_label
                FROM tournament_teams tt JOIN official_teams t ON t.id = tt.team_id
                WHERE tt.tournament_id = ?
                ORDER BY CASE WHEN tt.seed IS NULL THEN 1 ELSE 0 END, tt.seed, tt.registration_seq
                """, (rs, row) -> new TeamInfo(
                rs.getObject("team_id", UUID.class),
                rs.getString("name"),
                rs.getObject("seed", Integer.class),
                rs.getString("group_label")), tournamentId);
        Map<UUID, String> names = new HashMap<>();
        teamInfos.forEach(team -> names.put(team.id(), team.name()));
        Map<UUID, Integer> ratings = teamRatings(tournament.activitySlug(),
                teamInfos.stream().map(TeamInfo::id).toList());
        List<TournamentTeamResponse> teams = teamInfos.stream()
                .map(team -> new TournamentTeamResponse(team.id(), team.name(), team.seed(), team.groupLabel(),
                        ratings.get(team.id())))
                .toList();

        List<GroupStandingsResponse> groups = new ArrayList<>();
        for (Map.Entry<String, List<Standings.Row>> table : progression.groupTables(tournamentId).entrySet()) {
            List<StandingRowResponse> rows = table.getValue().stream()
                    .map(row -> new StandingRowResponse(row.position(), row.teamId(), names.get(row.teamId()),
                            row.seed(), row.played(), row.won(), row.drawn(), row.lost(), row.goalsFor(),
                            row.goalsAgainst(), row.goalDifference(), row.points(),
                            row.position() <= tournament.advancePerGroup()))
                    .toList();
            groups.add(new GroupStandingsResponse(table.getKey(), rows));
        }

        Map<UUID, FixtureResultResponse> results = results(tournamentId);
        Map<UUID, String> referees = new HashMap<>();
        jdbcTemplate.query("""
                SELECT DISTINCT f.referee_user_id, p.username FROM tournament_fixtures f
                JOIN player_profiles p ON p.user_id = f.referee_user_id
                WHERE f.tournament_id = ?
                """, rs -> {
            referees.put(rs.getObject("referee_user_id", UUID.class), rs.getString("username"));
        }, tournamentId);
        Map<UUID, Boolean> manages = new HashMap<>();
        teamInfos.forEach(team -> manages.put(team.id(), queries.isManager(team.id(), viewerId)));
        List<FixtureResponse> fixtures = new ArrayList<>();
        for (FixtureRow fixture : queries.fixtures(tournamentId)) {
            List<String> roles = new ArrayList<>();
            if (viewerId.equals(fixture.refereeId())) {
                roles.add("REFEREE");
            }
            if (fixture.homeTeamId() != null && manages.getOrDefault(fixture.homeTeamId(), false)) {
                roles.add("HOME_MANAGER");
            }
            if (fixture.awayTeamId() != null && manages.getOrDefault(fixture.awayTeamId(), false)) {
                roles.add("AWAY_MANAGER");
            }
            fixtures.add(new FixtureResponse(
                    fixture.id(),
                    fixture.stage(),
                    fixture.groupLabel(),
                    fixture.round(),
                    fixture.slot(),
                    fixture.homeTeamId(),
                    fixture.homeTeamId() == null ? null : names.get(fixture.homeTeamId()),
                    fixture.awayTeamId(),
                    fixture.awayTeamId() == null ? null : names.get(fixture.awayTeamId()),
                    fixture.status(),
                    fixture.homeScore(),
                    fixture.awayScore(),
                    fixture.winnerTeamId(),
                    fixture.refereeId(),
                    fixture.refereeId() == null ? null : referees.get(fixture.refereeId()),
                    results.get(fixture.id()),
                    List.copyOf(roles)));
        }
        List<String> viewerRoles = tournament.organiserId().equals(viewerId) ? List.of("ORGANISER") : List.of();
        return new TournamentResponse(
                tournament.id(),
                tournament.activitySlug(),
                tournament.name(),
                tournament.format(),
                tournament.groupCount(),
                tournament.advancePerGroup(),
                tournament.status(),
                tournament.organiserId(),
                header.organiserUsername(),
                header.championId(),
                header.championName(),
                viewerRoles,
                teams,
                groups,
                fixtures,
                header.createdAt());
    }

    private Map<UUID, FixtureResultResponse> results(UUID tournamentId) {
        Map<UUID, FixtureResultResponse> results = new HashMap<>();
        jdbcTemplate.query("""
                SELECT r.*, d.id AS dispute_id, d.status AS dispute_status, d.reason AS dispute_reason,
                       d.opened_by_user_id AS dispute_opened_by, d.reviewer_user_id AS dispute_reviewer,
                       d.resolution_note AS dispute_note, d.opened_at AS dispute_opened_at,
                       d.closed_at AS dispute_closed_at
                FROM fixture_results r
                JOIN tournament_fixtures f ON f.id = r.fixture_id
                LEFT JOIN result_disputes d ON d.result_id = r.id
                WHERE f.tournament_id = ?
                """, rs -> {
            UUID disputeId = rs.getObject("dispute_id", UUID.class);
            DisputeResponse dispute = disputeId == null ? null : new DisputeResponse(
                    disputeId,
                    DisputeStatus.valueOf(rs.getString("dispute_status")),
                    rs.getString("dispute_reason"),
                    rs.getObject("dispute_opened_by", UUID.class),
                    rs.getObject("dispute_reviewer", UUID.class),
                    rs.getString("dispute_note"),
                    rs.getTimestamp("dispute_opened_at").toInstant(),
                    instant(rs, "dispute_closed_at"));
            results.put(rs.getObject("fixture_id", UUID.class), new FixtureResultResponse(
                    rs.getObject("id", UUID.class),
                    ResultStatus.valueOf(rs.getString("status")),
                    rs.getInt("home_score"),
                    rs.getInt("away_score"),
                    rs.getObject("submitted_by_user_id", UUID.class),
                    rs.getObject("verified_by_user_id", UUID.class),
                    instant(rs, "verified_at"),
                    dispute));
        }, tournamentId);
        return results;
    }

    /** Current team ratings in the activity's active season (the base rating when there is none). */
    private Map<UUID, Integer> teamRatings(String activitySlug, List<UUID> teamIds) {
        record Season(UUID id, int base) {}
        List<Season> active = jdbcTemplate.query(
                "SELECT id, base_rating FROM seasons WHERE active_activity_slug = ?",
                (rs, row) -> new Season(rs.getObject("id", UUID.class), rs.getInt("base_rating")), activitySlug);
        Map<UUID, Integer> ratings = new HashMap<>();
        for (UUID teamId : teamIds) {
            ratings.put(teamId, active.isEmpty() ? EloRating.BASE_RATING
                    : ratingService.rating(active.get(0).id(), active.get(0).base(), SubjectType.TEAM, teamId));
        }
        return ratings;
    }

    private static Instant instant(ResultSet rs, String column) throws SQLException {
        Timestamp value = rs.getTimestamp(column);
        return value == null ? null : value.toInstant();
    }
}
