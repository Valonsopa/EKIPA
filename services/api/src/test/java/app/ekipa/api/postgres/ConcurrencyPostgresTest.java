package app.ekipa.api.postgres;

import app.ekipa.api.concurrency.ConcurrencyTests;

/** Parallel joins and roster changes on real PostgreSQL: no overbooking, no double membership (AC-02, AC-07). */
@PostgresTest
class ConcurrencyPostgresTest extends ConcurrencyTests {
}
