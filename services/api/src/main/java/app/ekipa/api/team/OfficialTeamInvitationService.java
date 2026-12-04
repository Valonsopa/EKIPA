package app.ekipa.api.team;

import app.ekipa.api.block.BlockService;
import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class OfficialTeamInvitationService {
    private static final Duration INVITATION_TTL = Duration.ofDays(7);
    private final JdbcTemplate jdbcTemplate;
    private final BlockService blockService;
    private final Clock clock;

    public OfficialTeamInvitationService(JdbcTemplate jdbcTemplate, BlockService blockService, Clock clock) {
        this.jdbcTemplate = jdbcTemplate;
        this.blockService = blockService;
        this.clock = clock;
    }

    @Transactional
    public OfficialTeamInvitationResponse invite(UUID inviterId, UUID teamId, UUID inviteeId) {
        if (inviterId.equals(inviteeId)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.BAD_REQUEST, "Cannot invite yourself");
        }
        List<TeamDetails> teams = jdbcTemplate.query("""
                SELECT t.activity_slug, t.owner_user_id,
                       m.role AS inviter_role
                FROM official_teams t
                LEFT JOIN official_team_memberships m
                  ON m.team_id = t.id AND m.user_id = ?
                WHERE t.id = ? AND t.status IN ('PENDING', 'ACTIVE')
                """, (rs, row) -> new TeamDetails(
                rs.getString("activity_slug"),
                rs.getObject("owner_user_id", UUID.class),
                rs.getString("inviter_role")), inviterId, teamId);
        if (teams.isEmpty()) {
            throw new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, "Team not found or not managed by user");
        }
        TeamDetails team = teams.get(0);
        if (!inviterId.equals(team.ownerId())
                && !"CAPTAIN".equals(team.inviterRole())
                && !"OWNER".equals(team.inviterRole())) {
            throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.FORBIDDEN, "Only team owners and captains can invite");
        }
        String activity = team.activitySlug();
        if (!userExists(inviteeId)) {
            throw new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, "User not found");
        }
        if (blockService.isBlocked(inviterId, inviteeId) || blockService.isBlocked(team.ownerId(), inviteeId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.FORBIDDEN, "Invitation is not allowed");
        }
        if (hasMembership(inviteeId, activity)) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.CONFLICT, "User already has an official team for this activity");
        }

        Timestamp now = Timestamp.from(clock.instant());
        Timestamp expires = Timestamp.from(clock.instant().plus(INVITATION_TTL));
        UUID invitationId = findExisting(teamId, inviteeId);
        if (invitationId == null) {
            invitationId = UUID.randomUUID();
            try {
                jdbcTemplate.update("""
                        INSERT INTO official_team_invitations
                            (id, team_id, inviter_user_id, invitee_user_id, status,
                             expires_at, created_at, updated_at)
                        VALUES (?, ?, ?, ?, 'PENDING', ?, ?, ?)
                        """, invitationId, teamId, inviterId, inviteeId, expires, now, now);
            } catch (DuplicateKeyException exception) {
                throw new ApiException(HttpStatus.CONFLICT, ErrorCode.CONFLICT, "Invitation already exists");
            }
        } else {
            jdbcTemplate.update("""
                    UPDATE official_team_invitations
                    SET inviter_user_id = ?, status = 'PENDING', expires_at = ?, updated_at = ?
                    WHERE id = ?
                    """, inviterId, expires, now, invitationId);
        }
        return findById(invitationId, inviterId);
    }

    // Not readOnly: expireDue() runs an UPDATE first, and PostgreSQL refuses writes in a READ ONLY transaction
    // (H2 ignores the flag, so only OfficialTeamInvitationPostgresTest catches this).
    @Transactional
    public List<OfficialTeamInvitationResponse> list(UUID userId) {
        expireDue();
        return jdbcTemplate.query(BlockService.sql("""
                SELECT i.id, i.team_id, t.name AS team_name, t.activity_slug,
                       i.inviter_user_id, ip.username AS inviter_username,
                       i.invitee_user_id, ep.username AS invitee_username,
                       i.status, i.invitee_user_id = ? AS incoming,
                       i.expires_at, i.created_at, i.updated_at
                FROM official_team_invitations i
                JOIN official_teams t ON t.id = i.team_id
                JOIN player_profiles ip ON ip.user_id = i.inviter_user_id
                JOIN player_profiles ep ON ep.user_id = i.invitee_user_id
                WHERE (i.inviter_user_id = ? OR i.invitee_user_id = ?)
                  AND i.status IN ('PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED', 'EXPIRED')
                  AND NOT_BLOCKED(i.inviter_user_id, i.invitee_user_id)
                  AND NOT_BLOCKED(t.owner_user_id, i.invitee_user_id)
                ORDER BY i.created_at DESC
                LIMIT 100
                """), this::map, userId, userId, userId);
    }

    @Transactional
    public void respond(UUID userId, UUID invitationId, String response) {
        // One membership per user and activity (AC-02): lock the user's row so that parallel accepts of
        // invitations from different teams run one after the other and the second one sees the first.
        jdbcTemplate.queryForList("SELECT id FROM users WHERE id = ? FOR UPDATE", UUID.class, userId);
        OfficialTeamInvitationResponse invitation = findById(invitationId, userId);
        if (!invitation.incoming()) {
            throw new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, "Invitation not found");
        }
        UUID ownerId = jdbcTemplate.queryForObject(
                "SELECT owner_user_id FROM official_teams WHERE id = ?", UUID.class, invitation.teamId());
        if (blockService.isBlocked(invitation.inviterUserId(), userId) || blockService.isBlocked(ownerId, userId)) {
            throw new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, "Invitation not found");
        }
        if (!"PENDING".equals(invitation.status())) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.CONFLICT, "Invitation is no longer pending");
        }
        if (invitation.expiresAt().isBefore(clock.instant())) {
            expire(invitationId);
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.CONFLICT, "Invitation expired");
        }
        if ("decline".equals(response)) {
            updateStatus(invitationId, "DECLINED");
            return;
        }
        if (!"accept".equals(response)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.BAD_REQUEST, "Unsupported invitation response");
        }
        String activity = jdbcTemplate.queryForObject(
                "SELECT activity_slug FROM official_teams WHERE id = ?", String.class, invitation.teamId());
        if (hasMembership(userId, activity)) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.TEAM_MEMBERSHIP_EXISTS);
        }
        Timestamp now = Timestamp.from(clock.instant());
        try {
            jdbcTemplate.update("""
                    INSERT INTO official_team_memberships (team_id, user_id, activity_slug, role, joined_at)
                    VALUES (?, ?, ?, 'MEMBER', ?)
                    """, invitation.teamId(), userId, activity, now);
        } catch (DuplicateKeyException duplicate) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.TEAM_MEMBERSHIP_EXISTS);
        }
        updateStatus(invitationId, "ACCEPTED");
    }

    @Transactional
    public void cancel(UUID userId, UUID invitationId) {
        int updated = jdbcTemplate.update("""
                UPDATE official_team_invitations
                SET status = 'CANCELLED', updated_at = ?
                WHERE id = ? AND inviter_user_id = ? AND status = 'PENDING'
                """, Timestamp.from(clock.instant()), invitationId, userId);
        if (updated == 0) {
            throw new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, "Pending invitation not found");
        }
    }

    private OfficialTeamInvitationResponse findById(UUID invitationId, UUID viewerId) {
        List<OfficialTeamInvitationResponse> rows = jdbcTemplate.query("""
                SELECT i.id, i.team_id, t.name AS team_name, t.activity_slug,
                       i.inviter_user_id, ip.username AS inviter_username,
                       i.invitee_user_id, ep.username AS invitee_username,
                       i.status, i.invitee_user_id = ? AS incoming,
                       i.expires_at, i.created_at, i.updated_at
                FROM official_team_invitations i
                JOIN official_teams t ON t.id = i.team_id
                JOIN player_profiles ip ON ip.user_id = i.inviter_user_id
                JOIN player_profiles ep ON ep.user_id = i.invitee_user_id
                WHERE i.id = ? AND (i.inviter_user_id = ? OR i.invitee_user_id = ?)
                """, this::map, viewerId, invitationId, viewerId, viewerId);
        return rows.stream().findFirst().orElseThrow(
                () -> new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, "Invitation not found"));
    }

    private void expireDue() {
        jdbcTemplate.update("""
                UPDATE official_team_invitations
                SET status = 'EXPIRED', updated_at = ?
                WHERE status = 'PENDING' AND expires_at <= ?
                """, Timestamp.from(clock.instant()), Timestamp.from(clock.instant()));
    }

    private void expire(UUID invitationId) {
        jdbcTemplate.update("""
                UPDATE official_team_invitations SET status = 'EXPIRED', updated_at = ?
                WHERE id = ? AND status = 'PENDING'
                """, Timestamp.from(clock.instant()), invitationId);
    }

    private void updateStatus(UUID invitationId, String status) {
        jdbcTemplate.update("""
                UPDATE official_team_invitations SET status = ?, updated_at = ?
                WHERE id = ? AND status = 'PENDING'
                """, status, Timestamp.from(clock.instant()), invitationId);
    }

    private UUID findExisting(UUID teamId, UUID inviteeId) {
        return jdbcTemplate.query("""
                SELECT id FROM official_team_invitations
                WHERE team_id = ? AND invitee_user_id = ?
                """, rs -> rs.next() ? rs.getObject(1, UUID.class) : null, teamId, inviteeId);
    }

    private boolean userExists(UUID userId) {
        Integer count = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM users WHERE id = ?", Integer.class, userId);
        return count != null && count > 0;
    }

    private boolean hasMembership(UUID userId, String activity) {
        Integer count = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM official_team_memberships
                WHERE user_id = ? AND activity_slug = ?
                """, Integer.class, userId, activity);
        return count != null && count > 0;
    }

    private OfficialTeamInvitationResponse map(ResultSet rs, int row) throws SQLException {
        return new OfficialTeamInvitationResponse(
                rs.getObject("id", UUID.class), rs.getObject("team_id", UUID.class),
                rs.getString("team_name"), rs.getString("activity_slug"),
                rs.getObject("inviter_user_id", UUID.class), rs.getString("inviter_username"),
                rs.getObject("invitee_user_id", UUID.class), rs.getString("invitee_username"),
                rs.getString("status"), rs.getBoolean("incoming"),
                rs.getTimestamp("expires_at").toInstant(), rs.getTimestamp("created_at").toInstant(),
                rs.getTimestamp("updated_at").toInstant());
    }

    private record TeamDetails(String activitySlug, UUID ownerId, String inviterRole) {}
}
