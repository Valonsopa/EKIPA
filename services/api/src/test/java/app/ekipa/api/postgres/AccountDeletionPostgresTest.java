package app.ekipa.api.postgres;

import app.ekipa.api.account.AccountDeletionFlowTests;
import app.ekipa.api.teammatch.TeamMatchTestClock;
import org.springframework.context.annotation.Import;

/** Account deletion, the grace period and anonymisation with consistent history (AC-25) on real PostgreSQL. */
@PostgresTest
@Import(TeamMatchTestClock.class)
class AccountDeletionPostgresTest extends AccountDeletionFlowTests {
}
