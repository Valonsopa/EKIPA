package app.ekipa.api.postgres;

import app.ekipa.api.tournament.RatingConcurrencyTests;

/**
 * AC-14 and AC-15 on real PostgreSQL: a verified ranked result changes ratings exactly once even when it is
 * submitted, confirmed or retried in parallel, and a dispute racing a confirmation freezes or comes too late.
 */
@PostgresTest
class RatingConcurrencyPostgresTest extends RatingConcurrencyTests {
}
