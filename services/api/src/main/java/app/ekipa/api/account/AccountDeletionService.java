package app.ekipa.api.account;

import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Account deletion (AC-25): a request, a grace period in which it can be cancelled, then a scheduled job that removes
 * personal data and anonymises the account in place. The user row keeps its id, so shared history (matches,
 * rosters, results, ratings, tournaments, moderation records) stays consistent. What is removed and what is kept is
 * documented in docs/privacy/account-deletion.md; keep that document in step with {@link #anonymise}.
 */
@Service
public class AccountDeletionService {
    private static final Logger LOG = LoggerFactory.getLogger(AccountDeletionService.class);
    /** Not a BCrypt hash, so no password can ever match it. */
    static final String UNUSABLE_PASSWORD_HASH = "!deleted";

    private final JdbcTemplate jdbcTemplate;
    private final PasswordEncoder passwordEncoder;
    private final Clock clock;
    private final TransactionTemplate transactionTemplate;
    private final Duration gracePeriod;

    private final app.ekipa.api.media.PortraitService portraits;
    private final app.ekipa.api.story.StoryService stories;

    public AccountDeletionService(
            JdbcTemplate jdbcTemplate,
            PasswordEncoder passwordEncoder,
            Clock clock,
            TransactionTemplate transactionTemplate,
            app.ekipa.api.media.PortraitService portraits,
            app.ekipa.api.story.StoryService stories,
            @Value("${app.account-deletion.grace-period:P30D}") Duration gracePeriod) {
        this.portraits = portraits;
        this.stories = stories;
        this.jdbcTemplate = jdbcTemplate;
        this.passwordEncoder = passwordEncoder;
        this.clock = clock;
        this.transactionTemplate = transactionTemplate;
        this.gracePeriod = gracePeriod;
    }

    @Transactional(readOnly = true)
    public AccountDeletionResponse status(UUID userId) {
        return jdbcTemplate.query("""
                SELECT status, requested_at, scheduled_for, cancelled_at
                FROM account_deletion_requests WHERE user_id = ?
                """, (rs, row) -> new AccountDeletionResponse(
                AccountDeletionStatus.valueOf(rs.getString("status")),
                rs.getTimestamp("requested_at").toInstant(),
                rs.getTimestamp("scheduled_for").toInstant(),
                rs.getTimestamp("cancelled_at") == null ? null : rs.getTimestamp("cancelled_at").toInstant()),
                userId).stream().findFirst()
                .orElse(new AccountDeletionResponse(AccountDeletionStatus.NONE, null, null, null));
    }

    @Transactional
    public AccountDeletionResponse request(UUID userId, String password) {
        String passwordHash = jdbcTemplate.queryForObject(
                "SELECT password_hash FROM users WHERE id = ? FOR UPDATE", String.class, userId);
        if (passwordHash == null || !passwordEncoder.matches(password, passwordHash)) {
            throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.PASSWORD_CONFIRMATION_FAILED);
        }
        Instant now = clock.instant();
        Instant scheduledFor = now.plus(gracePeriod);
        AccountDeletionStatus current = status(userId).status();
        if (current == AccountDeletionStatus.PENDING) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.ACCOUNT_DELETION_ALREADY_REQUESTED);
        }
        if (current == AccountDeletionStatus.NONE) {
            jdbcTemplate.update("""
                    INSERT INTO account_deletion_requests (user_id, status, requested_at, scheduled_for)
                    VALUES (?, 'PENDING', ?, ?)
                    """, userId, Timestamp.from(now), Timestamp.from(scheduledFor));
        } else {
            jdbcTemplate.update("""
                    UPDATE account_deletion_requests
                    SET status = 'PENDING', requested_at = ?, scheduled_for = ?, cancelled_at = NULL
                    WHERE user_id = ? AND status = 'CANCELLED'
                    """, Timestamp.from(now), Timestamp.from(scheduledFor), userId);
        }
        return status(userId);
    }

    @Transactional
    public AccountDeletionResponse cancel(UUID userId) {
        int updated = jdbcTemplate.update("""
                UPDATE account_deletion_requests SET status = 'CANCELLED', cancelled_at = ?
                WHERE user_id = ? AND status = 'PENDING'
                """, Timestamp.from(clock.instant()), userId);
        if (updated == 0) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.ACCOUNT_DELETION_NOT_REQUESTED);
        }
        return status(userId);
    }

    /**
     * Carries out every request whose grace period has ended. Each account is anonymised in its own transaction, so
     * one failure does not hold back the others. Running it twice, or while a user cancels, is harmless: an account
     * is only processed when its request is still PENDING and due at that moment.
     *
     * @return how many accounts were anonymised
     */
    @Scheduled(
            initialDelayString = "${app.account-deletion.check-ms:3600000}",
            fixedDelayString = "${app.account-deletion.check-ms:3600000}")
    public int processDueDeletions() {
        Instant now = clock.instant();
        List<UUID> due = jdbcTemplate.queryForList("""
                SELECT user_id FROM account_deletion_requests
                WHERE status = 'PENDING' AND scheduled_for <= ?
                ORDER BY scheduled_for LIMIT 500
                """, UUID.class, Timestamp.from(now));
        int done = 0;
        for (UUID userId : due) {
            try {
                Boolean anonymised = transactionTemplate.execute(status -> anonymise(userId, now));
                if (Boolean.TRUE.equals(anonymised)) {
                    done++;
                }
            } catch (RuntimeException failure) {
                LOG.error("Account deletion failed for one account; it stays PENDING and is retried", failure);
            }
        }
        return done;
    }

    private boolean anonymise(UUID userId, Instant now) {
        Timestamp at = Timestamp.from(now);
        jdbcTemplate.queryForObject("SELECT id FROM users WHERE id = ? FOR UPDATE", UUID.class, userId);
        int claimed = jdbcTemplate.update("""
                UPDATE account_deletion_requests SET status = 'COMPLETED', completed_at = ?
                WHERE user_id = ? AND status = 'PENDING' AND scheduled_for <= ?
                """, at, userId, at);
        if (claimed == 0) {
            return false; // cancelled meanwhile, or already done
        }
        String token = "deleted_" + userId.toString().replace("-", "").substring(0, 20);
        String placeholderEmail = "deleted-" + userId + "@deleted.invalid";

        // Sign-in data and every session.
        jdbcTemplate.update("""
                UPDATE users
                SET email = ?, email_normalized = ?, password_hash = ?, email_verified = FALSE,
                    verification_code_hash = NULL, verification_expires_at = NULL, verification_attempts = 0,
                    password_reset_code_hash = NULL, password_reset_expires_at = NULL, password_reset_attempts = 0,
                    password_reset_requested_at = NULL, deleted_at = ?
                WHERE id = ?
                """, placeholderEmail, placeholderEmail, UNUSABLE_PASSWORD_HASH, at, userId);
        jdbcTemplate.update("UPDATE user_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL",
                at, userId);

        // The public profile becomes a neutral, hidden placeholder.
        jdbcTemplate.update("""
                UPDATE player_profiles
                SET username = ?, username_normalized = ?, display_name = ?, city = NULL, bio = NULL,
                    visibility = 'PRIVATE', updated_at = ?
                WHERE user_id = ?
                """, token, token.toLowerCase(Locale.ROOT), token, at, userId);
        for (String table : List.of("player_activities", "player_activity_ranks", "steam_link_attempts",
                "steam_accounts", "user_rate_limits", "user_roles", "player_profile_details",
                "player_activity_preferences", "player_xp_events", "conversation_state", "notifications", "notification_preferences", "device_tokens")) {
            jdbcTemplate.update("DELETE FROM " + table + " WHERE user_id = ?", userId);
        }

        // The portrait file and its metadata go with the person.
        portraits.deleteFor(userId);
        // Photo posts (stories) and their files, and the record of which posts the person saw.
        stories.deleteAllFor(userId);

        // Messages are personal content: direct conversations go entirely, and the person's messages leave group chats
        // (retention for what remains is the open decision D9; nothing is kept for the deleted person).
        jdbcTemplate.update("DELETE FROM conversations WHERE kind = 'DIRECT' AND (direct_low = ? OR direct_high = ?)", userId, userId);
        jdbcTemplate.update("DELETE FROM messages WHERE sender_id = ?", userId);
        // The copy of a reported message kept for moderators goes too; the report itself stays (moderation record).
        jdbcTemplate.update("UPDATE moderation_reports SET evidence = NULL WHERE target_type = 'MESSAGE' AND target_user_id = ?",
                userId);

        // Social graph.
        jdbcTemplate.update("DELETE FROM friendships WHERE low_user_id = ? OR high_user_id = ?", userId, userId);
        jdbcTemplate.update("DELETE FROM friend_requests WHERE low_user_id = ? OR high_user_id = ?", userId, userId);
        jdbcTemplate.update("DELETE FROM user_blocks WHERE blocker_user_id = ? OR blocked_user_id = ?",
                userId, userId);

        // "Looking to Play" posts and their invitations are personal content: removed.
        jdbcTemplate.update("""
                DELETE FROM availability_invitations
                WHERE inviter_user_id = ? OR invitee_user_id = ?
                   OR availability_id IN (SELECT id FROM availability_posts WHERE user_id = ?)
                """, userId, userId, userId);
        jdbcTemplate.update("DELETE FROM availability_posts WHERE user_id = ?", userId);

        // Casual matches: past ones stay as history; upcoming ones the user organised are cancelled, and the user
        // leaves upcoming matches, waitlists and invitations.
        jdbcTemplate.update("DELETE FROM match_invitations WHERE inviter_user_id = ? OR invitee_user_id = ?",
                userId, userId);
        jdbcTemplate.update("DELETE FROM match_waitlist WHERE user_id = ?", userId);
        jdbcTemplate.update("""
                UPDATE matches SET status = 'CANCELLED', updated_at = ?
                WHERE owner_id = ? AND start_at > ? AND status <> 'CANCELLED'
                """, at, userId, at);
        jdbcTemplate.update("""
                DELETE FROM match_participants
                WHERE user_id = ? AND match_id IN (SELECT id FROM matches WHERE start_at > ? AND owner_id <> ?)
                """, userId, at, userId);
        jdbcTemplate.update("""
                UPDATE matches SET status = 'OPEN', updated_at = ?
                WHERE status = 'FULL' AND start_at > ?
                  AND (SELECT COUNT(*) FROM match_participants p WHERE p.match_id = matches.id) < max_players
                """, at, at);

        // Casual squads.
        jdbcTemplate.update("""
                UPDATE casual_squad_members SET status = 'LEFT', updated_at = ?
                WHERE user_id = ? AND status = 'ACTIVE'
                """, at, userId);
        jdbcTemplate.update("""
                UPDATE casual_squads SET status = 'CANCELLED', updated_at = ?
                WHERE owner_user_id = ? AND status <> 'CANCELLED'
                """, at, userId);
        jdbcTemplate.update("""
                UPDATE casual_squads SET status = 'OPEN', updated_at = ?
                WHERE status = 'FULL' AND (SELECT COUNT(*) FROM casual_squad_members m
                    WHERE m.squad_id = casual_squads.id AND m.status = 'ACTIVE') < max_members
                """, at);

        // Official teams: ownership passes to a captain (else the longest-standing member); a team with nobody
        // left is archived. The user leaves every team; past rosters and results keep referring to the account.
        List<UUID> ownedTeams = jdbcTemplate.queryForList("""
                SELECT id FROM official_teams WHERE owner_user_id = ? AND status <> 'ARCHIVED'
                """, UUID.class, userId);
        for (UUID teamId : ownedTeams) {
            List<UUID> successors = jdbcTemplate.queryForList("""
                    SELECT user_id FROM official_team_memberships
                    WHERE team_id = ? AND user_id <> ?
                    ORDER BY CASE role WHEN 'CAPTAIN' THEN 0 ELSE 1 END, joined_at, user_id
                    """, UUID.class, teamId, userId);
            if (successors.isEmpty()) {
                jdbcTemplate.update("UPDATE official_teams SET status = 'ARCHIVED', updated_at = ? WHERE id = ?",
                        at, teamId);
            } else {
                UUID successor = successors.get(0);
                jdbcTemplate.update("UPDATE official_teams SET owner_user_id = ?, updated_at = ? WHERE id = ?",
                        successor, at, teamId);
                jdbcTemplate.update("""
                        UPDATE official_team_memberships SET role = 'OWNER' WHERE team_id = ? AND user_id = ?
                        """, teamId, successor);
            }
        }
        jdbcTemplate.update("DELETE FROM official_team_memberships WHERE user_id = ?", userId);
        jdbcTemplate.update("""
                UPDATE official_team_invitations SET status = 'CANCELLED', updated_at = ?
                WHERE (inviter_user_id = ? OR invitee_user_id = ?) AND status = 'PENDING'
                """, at, userId, userId);
        jdbcTemplate.update("""
                UPDATE team_creator_licenses SET revoked_at = ?
                WHERE user_id = ? AND revoked_at IS NULL
                """, at, userId);
        return true;
    }
}
