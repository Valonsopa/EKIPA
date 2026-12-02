package app.ekipa.api.postgres;

import app.ekipa.api.teammatch.TeamMatchFlowTests;
import app.ekipa.api.teammatch.TeamMatchTestClock;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.TestPropertySource;

/** The team-match, check-in and no-show tests (AC-18) on real PostgreSQL. */
@PostgresTest
@Import(TeamMatchTestClock.class)
@TestPropertySource(properties = "app.auth.access-token-minutes=" + TeamMatchFlowTests.ACCESS_TOKEN_MINUTES)
class TeamMatchPostgresTest extends TeamMatchFlowTests {
}
