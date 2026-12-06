package app.ekipa.api.profile;

import app.ekipa.api.block.BlockService;
import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Public player profile (T14). A profile that does not exist, is deleted, unverified, blocked in either direction or
 * hidden from the viewer answers exactly like a missing one (404), so nothing leaks about why.
 */
@Service
public class PublicProfileService {
    private final JdbcTemplate jdbc;
    private final BlockService blocks;
    private final ProfileDetailsService detailsService;

    public PublicProfileService(JdbcTemplate jdbc, BlockService blocks, ProfileDetailsService detailsService) {
        this.jdbc = jdbc;
        this.blocks = blocks;
        this.detailsService = detailsService;
    }

    @Transactional(readOnly = true)
    public PublicProfileResponse get(UUID viewerId, UUID playerId) {
        ApiException missing = new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, "Player not found");
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT p.username, p.display_name, p.city, p.country_code, p.show_flag, p.bio, p.visibility,
                       u.email_verified, u.deleted_at
                FROM player_profiles p JOIN users u ON u.id = p.user_id WHERE p.user_id = ?
                """, playerId);
        if (rows.isEmpty()) {
            throw missing;
        }
        Map<String, Object> p = rows.get(0);
        boolean self = viewerId.equals(playerId);
        if (!self) {
            if (p.get("deleted_at") != null || !Boolean.TRUE.equals(p.get("email_verified")) || blocks.isBlocked(viewerId, playerId)) {
                throw missing;
            }
        }
        String relationship = self ? "SELF" : relationship(viewerId, playerId);
        boolean friends = self || "FRIENDS".equals(relationship);
        String visibility = String.valueOf(p.get("visibility"));
        if (!self && !("PUBLIC".equals(visibility) || ("FRIENDS".equals(visibility) && friends))) {
            throw missing;
        }

        ProfileDetailsResponse all = detailsService.get(playerId);
        Map<String, String> privacy = all.fieldPrivacy();
        boolean languages = allowed(privacy.get("languages"), self, friends);
        boolean interests = allowed(privacy.get("interests"), self, friends);
        boolean frequency = allowed(privacy.get("frequency"), self, friends);
        boolean style = allowed(privacy.get("playStyle"), self, friends);
        boolean schedule = allowed(privacy.get("schedule"), self, friends);
        boolean preferences = allowed(privacy.get("preferences"), self, friends);
        ProfileDetailsResponse visible = new ProfileDetailsResponse(
                languages ? all.languages() : List.of(),
                interests ? all.interests() : List.of(),
                frequency ? all.trainingFrequency() : null,
                frequency ? all.playFrequency() : null,
                style ? all.playStyle() : null,
                schedule ? all.preferredDays() : List.of(),
                schedule ? all.preferredTimes() : List.of(),
                self ? privacy : new LinkedHashMap<>(),
                preferences ? all.activityPreferences() : List.of());

        List<String> slugs = jdbc.queryForList(
                "SELECT activity_slug FROM player_activities WHERE user_id = ? ORDER BY activity_slug", String.class, playerId);
        List<ActivityRankResponse> ranks = jdbc.query(
                "SELECT activity_slug, rank_code FROM player_activity_ranks WHERE user_id = ? ORDER BY activity_slug",
                (rs, i) -> new ActivityRankResponse(rs.getString("activity_slug"), rs.getString("rank_code")), playerId);
        // The flag is shown only when the owner chose to show it.
        String country = Boolean.TRUE.equals(p.get("show_flag")) || self ? (String) p.get("country_code") : null;
        return new PublicProfileResponse(playerId, (String) p.get("username"), (String) p.get("display_name"),
                (String) p.get("city"), country, (String) p.get("bio"), relationship, new ArrayList<>(slugs), ranks, visible);
    }

    private String relationship(UUID viewer, UUID player) {
        Integer friends = jdbc.queryForObject("""
                SELECT COUNT(*) FROM friendships
                WHERE (low_user_id = ? AND high_user_id = ?) OR (low_user_id = ? AND high_user_id = ?)
                """, Integer.class, viewer, player, player, viewer);
        if (friends != null && friends > 0) {
            return "FRIENDS";
        }
        List<UUID> requesters = jdbc.query("""
                SELECT requester_user_id FROM friend_requests
                WHERE status = 'PENDING'
                  AND ((low_user_id = ? AND high_user_id = ?) OR (low_user_id = ? AND high_user_id = ?))
                """, (rs, i) -> rs.getObject("requester_user_id", UUID.class), viewer, player, player, viewer);
        if (requesters.isEmpty()) {
            return "NONE";
        }
        return requesters.get(0).equals(viewer) ? "REQUEST_SENT" : "REQUEST_RECEIVED";
    }

    private static boolean allowed(String level, boolean self, boolean friends) {
        if (self) {
            return true;
        }
        return "PUBLIC".equals(level) || ("FRIENDS".equals(level) && friends);
    }
}
