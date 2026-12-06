package db.migration;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;

/**
 * Lets a single chat message be reported (target type MESSAGE) and keeps a copy of the reported text for the
 * moderator. The target_type CHECK from V26 has no name, and H2 and PostgreSQL name it differently, so this
 * migration finds it through information_schema (both databases have it) instead of naming it in SQL.
 */
public class V40__report_message_target extends BaseJavaMigration {
    @Override
    public void migrate(Context context) throws Exception {
        Connection connection = context.getConnection();
        List<String> names = new ArrayList<>();
        try (PreparedStatement query = connection.prepareStatement("""
                SELECT tc.constraint_name, cc.check_clause
                FROM information_schema.table_constraints tc
                JOIN information_schema.check_constraints cc
                  ON cc.constraint_name = tc.constraint_name AND cc.constraint_schema = tc.constraint_schema
                WHERE LOWER(tc.table_name) = 'moderation_reports' AND tc.constraint_type = 'CHECK'
                """);
                ResultSet rows = query.executeQuery()) {
            while (rows.next()) {
                String clause = rows.getString(2).toUpperCase();
                // The V26 CHECK lists the target types; NOT NULL checks (PostgreSQL lists those too) do not.
                if (clause.contains("TARGET_TYPE") && clause.contains("'TEAM'")) {
                    names.add(rows.getString(1));
                }
            }
        }
        if (names.size() != 1) {
            throw new IllegalStateException("Expected one target_type CHECK on moderation_reports, found " + names);
        }
        try (Statement statement = connection.createStatement()) {
            statement.execute("ALTER TABLE moderation_reports DROP CONSTRAINT \"" + names.get(0) + "\"");
            statement.execute("ALTER TABLE moderation_reports ADD CONSTRAINT moderation_reports_target_type_check "
                    + "CHECK (target_type IN ('USER', 'POST', 'MATCH', 'TEAM', 'MESSAGE'))");
            statement.execute("ALTER TABLE moderation_reports ADD COLUMN evidence VARCHAR(2000)");
        }
    }
}
