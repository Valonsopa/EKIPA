package app.ekipa.api.profile;

import app.ekipa.api.security.AuthPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Privacy switches that are not part of the profile text (T16). */
@RestController
public class SocialSettingsController {
    public record SocialSettings(@NotNull Boolean friendRequestsOpen) {
    }

    private final JdbcTemplate jdbc;

    public SocialSettingsController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping("/v1/me/social-settings")
    public SocialSettings get(@AuthenticationPrincipal AuthPrincipal p) {
        Boolean open = jdbc.queryForObject("SELECT friend_requests_open FROM player_profiles WHERE user_id = ?", Boolean.class, p.userId());
        return new SocialSettings(open == null || open);
    }

    @PutMapping("/v1/me/social-settings")
    public SocialSettings put(@AuthenticationPrincipal AuthPrincipal p, @Valid @RequestBody SocialSettings body) {
        jdbc.update("UPDATE player_profiles SET friend_requests_open = ? WHERE user_id = ?", body.friendRequestsOpen(), p.userId());
        return body;
    }
}
