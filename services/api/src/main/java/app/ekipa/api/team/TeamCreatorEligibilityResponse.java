package app.ekipa.api.team;

import java.util.List;

/**
 * GET /v1/teams/creator-eligibility. {@code reasons} is empty exactly when {@code eligible}; {@code activitySlugs}
 * lists the profile activities the user can create a team for (empty when not eligible).
 */
public record TeamCreatorEligibilityResponse(boolean eligible, List<Reason> reasons, List<String> activitySlugs) {
    public enum Reason {
        EMAIL_NOT_VERIFIED,
        TEAM_CREATOR_LICENCE_REQUIRED,
        NO_ACTIVITY_ON_PROFILE
    }
}
