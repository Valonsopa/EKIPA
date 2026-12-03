package app.ekipa.api.tournament;

import java.sql.ResultSet;
import java.sql.SQLException;

public enum TournamentStatus {
    REGISTRATION,
    GROUP_STAGE,
    KNOCKOUT,
    COMPLETED,
    /** Cancelled by staff in the admin panel (T07); stored in {@code cancelled_at}, next to the stage it reached. */
    CANCELLED;

    /** Reads the status of a tournament row that has the {@code status} and {@code cancelled_at} columns. */
    public static TournamentStatus of(ResultSet rs) throws SQLException {
        return rs.getTimestamp("cancelled_at") != null ? CANCELLED : valueOf(rs.getString("status"));
    }
}
