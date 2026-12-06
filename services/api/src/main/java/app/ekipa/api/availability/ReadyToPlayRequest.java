package app.ekipa.api.availability;

/** Both fields optional: the default duration and the first sport on the profile are used when omitted. */
public record ReadyToPlayRequest(Integer durationMinutes, String activitySlug) {
}
