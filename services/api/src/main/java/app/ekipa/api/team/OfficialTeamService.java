package app.ekipa.api.team;

import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import app.ekipa.api.error.FieldErrorCode;
import app.ekipa.api.block.BlockService;
import app.ekipa.api.teammatch.TeamRosterLock;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class OfficialTeamService {
    private static final String COLUMNS = """
            t.id, t.owner_user_id, p.username AS owner_username, t.activity_slug,
            a.name AS activity_name, t.name, t.description, t.status, t.city_id, t.recruiting,
            (SELECT COUNT(*) FROM official_team_memberships m WHERE m.team_id = t.id) AS member_count,
            CASE WHEN t.owner_user_id = ? THEN 'OWNER'
                 WHEN EXISTS (SELECT 1 FROM official_team_memberships vm
                              WHERE vm.team_id = t.id AND vm.user_id = ? AND vm.role = 'CAPTAIN')
                 THEN 'CAPTAIN'
                 WHEN EXISTS (SELECT 1 FROM official_team_memberships vm
                              WHERE vm.team_id = t.id AND vm.user_id = ?)
                 THEN 'MEMBER' ELSE 'NONE' END AS viewer_status,
            t.created_at
            """;

    private final JdbcTemplate jdbcTemplate;
    private final Clock clock;
    private final TeamRosterLock rosterLock;

    public OfficialTeamService(JdbcTemplate jdbcTemplate, Clock clock, TeamRosterLock rosterLock) {
        this.jdbcTemplate = jdbcTemplate;
        this.clock = clock;
        this.rosterLock = rosterLock;
    }

    @Transactional
    public OfficialTeamResponse create(UUID ownerId, OfficialTeamCreateRequest request) {
        String activity = request.activitySlug().trim().toLowerCase(Locale.ROOT);
        String name = request.name().trim();
        if (!hasSelectedActivity(ownerId, activity)) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.ACTIVITY_NOT_ON_PROFILE);
        }
        if (!isEmailVerified(ownerId)) {
            // 422 kept from before (the contract table lists 403 for sign-in); the app maps the code, not the status.
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.EMAIL_NOT_VERIFIED);
        }
        if (!hasValidLicense(ownerId, activity)) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.TEAM_CREATOR_LICENCE_REQUIRED);
        }

        // Names are unique per activity, archived teams included (official_teams_activity_name_idx).
        Integer sameName = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM official_teams WHERE activity_slug = ? AND name_normalized = ?
                """, Integer.class, activity, name.toLowerCase(Locale.ROOT));
        if (sameName != null && sameName > 0) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.TEAM_NAME_TAKEN);
        }
        Integer memberships = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM official_team_memberships WHERE user_id = ? AND activity_slug = ?
                """, Integer.class, ownerId, activity);
        if (memberships != null && memberships > 0) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.TEAM_MEMBERSHIP_EXISTS);
        }

        String cityId = request.cityId() == null || request.cityId().isBlank() ? null : request.cityId().trim();
        if (cityId != null) {
            Integer known = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM cities WHERE id = ?", Integer.class, cityId);
            if (known == null || known == 0) {
                throw ApiException.invalidField("cityId", FieldErrorCode.INVALID_FORMAT);
            }
        }
        UUID teamId = UUID.randomUUID();
        Timestamp now = Timestamp.from(clock.instant());
        try {
            jdbcTemplate.update("""
                    INSERT INTO official_teams
                        (id, owner_user_id, activity_slug, name, name_normalized, description,
                         city_id, recruiting, status, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?)
                    """,
                    teamId, ownerId, activity, name, name.toLowerCase(Locale.ROOT),
                    request.description() == null || request.description().isBlank()
                            ? null : request.description().trim(),
                    cityId, Boolean.TRUE.equals(request.recruiting()),
                    now, now);
            jdbcTemplate.update("""
                    INSERT INTO official_team_memberships
                        (team_id, user_id, activity_slug, role, joined_at)
                    VALUES (?, ?, ?, 'OWNER', ?)
                    """, teamId, ownerId, activity, now);
        } catch (DuplicateKeyException exception) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.CONFLICT, "A team with this name or membership was created concurrently");
        }
        return findVisible(teamId, ownerId, "sq");
    }

    /**
     * Whether the user may create an official team, checked before the create form is shown (contract section 2).
     * Without {@code activitySlug} the answer is for any activity on the profile; {@code activitySlugs} lists the
     * profile activities a team can be created for right now.
     */
    @Transactional(readOnly = true)
    public TeamCreatorEligibilityResponse creatorEligibility(UUID userId, String activitySlug) {
        String requested = activitySlug == null || activitySlug.isBlank()
                ? null : activitySlug.trim().toLowerCase(Locale.ROOT);
        List<String> profileActivities = jdbcTemplate.queryForList("""
                SELECT activity_slug FROM player_activities WHERE user_id = ? ORDER BY activity_slug
                """, String.class, userId);
        List<String> candidates = requested == null
                ? profileActivities
                : profileActivities.stream().filter(requested::equals).toList();
        List<TeamCreatorEligibilityResponse.Reason> reasons = new java.util.ArrayList<>();
        if (!isEmailVerified(userId)) {
            reasons.add(TeamCreatorEligibilityResponse.Reason.EMAIL_NOT_VERIFIED);
        }
        List<String> licensed = candidates.stream().filter(activity -> hasValidLicense(userId, activity)).toList();
        if (candidates.isEmpty()) {
            reasons.add(TeamCreatorEligibilityResponse.Reason.NO_ACTIVITY_ON_PROFILE);
        } else if (licensed.isEmpty()) {
            reasons.add(TeamCreatorEligibilityResponse.Reason.TEAM_CREATOR_LICENCE_REQUIRED);
        }
        return new TeamCreatorEligibilityResponse(reasons.isEmpty(), reasons,
                reasons.isEmpty() ? licensed : List.of());
    }

    @Transactional(readOnly = true)
    public List<OfficialTeamResponse> list(UUID viewerId, String activitySlug, String query, String locale) {
        String activity = activitySlug == null || activitySlug.isBlank()
                ? null : activitySlug.trim().toLowerCase(Locale.ROOT);
        String normalizedQuery = query == null || query.isBlank()
                ? null : query.trim().toLowerCase(Locale.ROOT);
        String normalizedLocale = locale == null ? "sq" : locale.toLowerCase(Locale.ROOT);
        if (!List.of("sq", "mk", "en").contains(normalizedLocale)) {
            throw ApiException.invalidField("locale", FieldErrorCode.INVALID_FORMAT);
        }
        if (normalizedQuery != null && (normalizedQuery.length() < 2 || normalizedQuery.length() > 50)) {
            throw ApiException.invalidField("q", normalizedQuery.length() < 2 ? FieldErrorCode.TOO_SHORT : FieldErrorCode.TOO_LONG);
        }
        return jdbcTemplate.query(BlockService.sql("""
                SELECT %s
                FROM official_teams t
                JOIN player_profiles p ON p.user_id = t.owner_user_id
                JOIN activity_translations a
                  ON a.activity_slug = t.activity_slug AND a.locale = ?
                WHERE t.status IN ('PENDING', 'ACTIVE')
                  AND (t.owner_user_id = ? OR p.visibility = 'PUBLIC' OR (
                      p.visibility = 'FRIENDS' AND EXISTS (
                          SELECT 1 FROM friendships f
                          WHERE (f.low_user_id = ? AND f.high_user_id = t.owner_user_id)
                             OR (f.high_user_id = ? AND f.low_user_id = t.owner_user_id)
                      )
                  ))
                  AND NOT_BLOCKED(?, t.owner_user_id)
                  AND (CAST(? AS VARCHAR) IS NULL OR t.activity_slug = CAST(? AS VARCHAR))
                  AND (CAST(? AS VARCHAR) IS NULL OR
                       POSITION(CAST(? AS VARCHAR) IN LOWER(t.name)) > 0 OR
                       POSITION(CAST(? AS VARCHAR) IN LOWER(COALESCE(t.description, ''))) > 0 OR
                       POSITION(CAST(? AS VARCHAR) IN LOWER(p.username)) > 0)
                ORDER BY CASE WHEN t.status = 'ACTIVE' THEN 0 ELSE 1 END,
                         t.created_at DESC, LOWER(t.name)
                LIMIT 50
                """.formatted(COLUMNS)), this::map,
                viewerId, viewerId, viewerId, normalizedLocale,
                viewerId, viewerId, viewerId,
                viewerId, viewerId,
                activity, activity,
                normalizedQuery, normalizedQuery, normalizedQuery, normalizedQuery);
    }

    @Transactional
    public void archive(UUID ownerId, UUID teamId) {
        int updated = jdbcTemplate.update("""
                UPDATE official_teams
                SET status = 'ARCHIVED', updated_at = ?
                WHERE id = ? AND owner_user_id = ? AND status IN ('PENDING', 'ACTIVE')
                """, Timestamp.from(clock.instant()), teamId, ownerId);
        if (updated == 0) {
            throw new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, "Official team not found");
        }
    }

    @Transactional
    public void changeRole(UUID ownerId, UUID teamId, UUID memberId, String role) {
        if (!List.of("CAPTAIN", "MEMBER").contains(role)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.BAD_REQUEST, "Unsupported team role");
        }
        int updated = jdbcTemplate.update("""
                UPDATE official_team_memberships
                SET role = ?
                WHERE team_id = ?
                  AND user_id = ?
                  AND user_id <> ?
                  AND EXISTS (
                      SELECT 1 FROM official_teams
                      WHERE id = ? AND owner_user_id = ? AND status IN ('PENDING', 'ACTIVE')
                  )
                """, role, teamId, memberId, ownerId, teamId, ownerId);
        if (updated == 0) {
            throw new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, "Team member not found");
        }
    }

    @Transactional
    public void removeMember(UUID managerId, UUID teamId, UUID memberId) {
        rosterLock.lockTeam(teamId);
        if (isMember(teamId, managerId)) {
            rosterLock.ensureNotLocked(teamId, memberId);
        }
        int removed = jdbcTemplate.update("""
                DELETE FROM official_team_memberships
                WHERE team_id = ? AND user_id = ? AND user_id <> ?
                  AND EXISTS (
                      SELECT 1
                      FROM official_teams t
                      JOIN official_team_memberships manager
                        ON manager.team_id = t.id AND manager.user_id = ?
                      JOIN official_team_memberships target
                        ON target.team_id = t.id AND target.user_id = ?
                      WHERE t.id = ? AND t.status IN ('PENDING', 'ACTIVE')
                        AND (
                            (manager.role = 'OWNER' AND target.role IN ('CAPTAIN', 'MEMBER'))
                            OR (manager.role = 'CAPTAIN' AND target.role = 'MEMBER')
                        )
                  )
                """, teamId, memberId, managerId, managerId, memberId, teamId);
        if (removed == 0) {
            throw new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, "Team member not found");
        }
        jdbcTemplate.update("""
                UPDATE official_team_invitations
                SET status = 'CANCELLED', updated_at = ?
                WHERE team_id = ? AND invitee_user_id = ? AND status = 'PENDING'
                """, Timestamp.from(clock.instant()), teamId, memberId);
    }

    @Transactional
    public void leave(UUID userId, UUID teamId) {
        rosterLock.lockTeam(teamId);
        String role = jdbcTemplate.query("""
                SELECT m.role
                FROM official_team_memberships m
                JOIN official_teams t ON t.id = m.team_id
                WHERE m.team_id = ? AND m.user_id = ? AND t.status IN ('PENDING', 'ACTIVE')
                """, rs -> rs.next() ? rs.getString(1) : null, teamId, userId);
        if (role == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, "Team membership not found");
        }
        if ("OWNER".equals(role)) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.CONFLICT, "Owner must archive the team");
        }
        rosterLock.ensureNotLocked(teamId, userId);
        jdbcTemplate.update("""
                DELETE FROM official_team_memberships WHERE team_id = ? AND user_id = ?
                """, teamId, userId);
    }

    @Transactional(readOnly = true)
    public List<OfficialTeamMemberResponse> members(UUID viewerId, UUID teamId) {
        Integer visible = jdbcTemplate.queryForObject(BlockService.sql("""
                SELECT COUNT(*)
                FROM official_teams t
                WHERE t.id = ? AND t.status IN ('PENDING', 'ACTIVE')
                  AND (
                      t.owner_user_id = ?
                      OR EXISTS (
                          SELECT 1 FROM official_team_memberships vm
                          WHERE vm.team_id = t.id AND vm.user_id = ?
                      )
                  )
                  AND NOT_BLOCKED(?, t.owner_user_id)
                """), Integer.class, teamId, viewerId, viewerId, viewerId, viewerId);
        if (visible == null || visible == 0) {
            throw new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, "Team roster not found");
        }
        return jdbcTemplate.query(BlockService.sql("""
                SELECT m.user_id, p.username, p.display_name, m.role, m.joined_at
                FROM official_team_memberships m
                JOIN player_profiles p ON p.user_id = m.user_id
                WHERE m.team_id = ? AND NOT_BLOCKED(?, m.user_id)
                ORDER BY CASE m.role WHEN 'OWNER' THEN 0 WHEN 'CAPTAIN' THEN 1 ELSE 2 END,
                         m.joined_at, LOWER(p.username)
                """), (rs, row) -> new OfficialTeamMemberResponse(
                        rs.getObject("user_id", UUID.class),
                        rs.getString("username"),
                        rs.getString("display_name"),
                        rs.getString("role"),
                        rs.getTimestamp("joined_at").toInstant()), teamId, viewerId, viewerId);
    }

    private OfficialTeamResponse findVisible(UUID teamId, UUID viewerId, String locale) {
        List<OfficialTeamResponse> rows = jdbcTemplate.query(BlockService.sql("""
                SELECT %s
                FROM official_teams t
                JOIN player_profiles p ON p.user_id = t.owner_user_id
                JOIN activity_translations a
                  ON a.activity_slug = t.activity_slug AND a.locale = ?
                WHERE t.id = ? AND (
                    t.owner_user_id = ? OR p.visibility = 'PUBLIC' OR (
                        p.visibility = 'FRIENDS' AND EXISTS (
                            SELECT 1 FROM friendships f
                            WHERE (f.low_user_id = ? AND f.high_user_id = t.owner_user_id)
                               OR (f.high_user_id = ? AND f.low_user_id = t.owner_user_id)
                        )
                    )
                ) AND NOT_BLOCKED(?, t.owner_user_id)
                """.formatted(COLUMNS)), this::map,
                viewerId, viewerId, viewerId, locale, teamId,
                viewerId, viewerId, viewerId, viewerId, viewerId);
        return rows.stream().findFirst().orElseThrow(
                () -> new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, "Official team not found"));
    }

    private boolean isMember(UUID teamId, UUID userId) {
        Integer count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM official_team_memberships WHERE team_id = ? AND user_id = ?",
                Integer.class, teamId, userId);
        return count != null && count > 0;
    }

    private boolean hasSelectedActivity(UUID userId, String activity) {
        Integer count = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM player_activities WHERE user_id = ? AND activity_slug = ?
                """, Integer.class, userId, activity);
        return count != null && count > 0;
    }

    private boolean isEmailVerified(UUID userId) {
        Integer count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM users WHERE id = ? AND email_verified = TRUE", Integer.class, userId);
        return count != null && count > 0;
    }

    private boolean hasValidLicense(UUID userId, String activity) {
        Integer count = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM team_creator_licenses
                WHERE user_id = ? AND activity_slug = ?
                  AND revoked_at IS NULL
                  AND (expires_at IS NULL OR expires_at > ?)
                """, Integer.class, userId, activity, Timestamp.from(clock.instant()));
        Integer goldRankCount = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM player_activity_ranks
                WHERE user_id = ? AND activity_slug = ? AND rank_code = 'GOLD_I'
                """, Integer.class, userId, activity);
        return (count != null && count > 0) || (goldRankCount != null && goldRankCount > 0);
    }

    private OfficialTeamResponse map(ResultSet resultSet, int rowNumber) throws SQLException {
        return new OfficialTeamResponse(
                resultSet.getObject("id", UUID.class),
                resultSet.getObject("owner_user_id", UUID.class),
                resultSet.getString("owner_username"),
                resultSet.getString("activity_slug"),
                resultSet.getString("activity_name"),
                resultSet.getString("name"),
                resultSet.getString("description"),
                OfficialTeamStatus.valueOf(resultSet.getString("status")),
                resultSet.getInt("member_count"),
                OfficialTeamViewerStatus.valueOf(resultSet.getString("viewer_status")),
                resultSet.getString("city_id"),
                resultSet.getBoolean("recruiting"),
                resultSet.getTimestamp("created_at").toInstant());
    }
}
