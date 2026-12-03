package app.ekipa.api.esports;

/**
 * CS2 stats as FACEIT reports them. A field FACEIT did not send stays {@code null}; nothing is filled in.
 */
public record FaceitStats(String faceitPlayerId, String nickname, Integer skillLevel, Integer elo) {
}
