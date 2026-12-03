package app.ekipa.api.rating;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.ekipa.api.rating.EloRating.Outcome;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/** The rating formula of docs/adr/0002-elo-ratings-and-seasons.md, value by value. */
class EloRatingTest {
    @ParameterizedTest(name = "{0} v {1}, {2}: {3}")
    @CsvSource({
            // rating, opponent, outcome, expected change (K = 32)
            "1000, 1000, WIN, 16",
            "1000, 1000, DRAW, 0",
            "1000, 1000, LOSS, -16",
            "1200, 1000, WIN, 8",
            "1200, 1000, DRAW, -8",
            "1200, 1000, LOSS, -24",
            "1000, 1200, WIN, 24",
            "1000, 1200, DRAW, 8",
            "1000, 1200, LOSS, -8",
            "1016, 984, WIN, 15",
            "984, 1016, LOSS, -15",
            "1800, 1000, WIN, 0",
            "1000, 1800, WIN, 32"
    })
    void changeFollowsTheEloFormula(int rating, int opponent, Outcome outcome, int expected) {
        assertThat(EloRating.delta(rating, opponent, outcome)).isEqualTo(expected);
    }

    @ParameterizedTest(name = "{0} v {1}")
    @CsvSource({"1000, 1000", "1200, 1000", "1016, 984", "1450, 1210", "1000, 1800"})
    void bothSidesOfAGameMoveByTheSameAmount(int rating, int opponent) {
        for (Outcome outcome : Outcome.values()) {
            assertThat(EloRating.delta(rating, opponent, outcome))
                    .isEqualTo(-EloRating.delta(opponent, rating, outcome.opposite()));
        }
        assertThat(EloRating.expected(rating, opponent) + EloRating.expected(opponent, rating)).isCloseTo(1.0,
                org.assertj.core.data.Offset.offset(1e-9));
    }

    @ParameterizedTest(name = "{0} at {2}% -> {3}")
    @CsvSource({
            // previous, base, carry-over percent, start of the next season
            "1100, 1000, 50, 1050",
            "900, 1000, 50, 950",
            "1017, 1000, 50, 1009",
            "983, 1000, 50, 991",
            "1300, 1000, 0, 1000",
            "700, 1000, 0, 1000",
            "1300, 1000, 100, 1300",
            "1240, 1000, 25, 1060"
    })
    void aNewSeasonKeepsTheCarryOverShareOfEachRating(int previous, int base, int percent, int expected) {
        assertThat(EloRating.carryOver(previous, base, percent)).isEqualTo(expected);
    }

    @Test
    void outcomesComeFromTheScore() {
        assertThat(Outcome.of(3, 1)).isEqualTo(Outcome.WIN);
        assertThat(Outcome.of(2, 2)).isEqualTo(Outcome.DRAW);
        assertThat(Outcome.of(0, 1)).isEqualTo(Outcome.LOSS);
    }

    @Test
    void ratingsHaveAFloorAndCarryOverIsBounded() {
        assertThat(EloRating.apply(110, -24)).isEqualTo(EloRating.MIN_RATING);
        assertThat(EloRating.apply(1000, 16)).isEqualTo(1016);
        assertThatThrownBy(() -> EloRating.carryOver(1000, 1000, 101)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> EloRating.carryOver(1000, 1000, -1)).isInstanceOf(IllegalArgumentException.class);
    }
}
