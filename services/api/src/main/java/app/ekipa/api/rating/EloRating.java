package app.ekipa.api.rating;

/**
 * The rating formula (docs/adr/0002-elo-ratings-and-seasons.md). Pure functions, no database.
 *
 * <p>Expected score of A against B: {@code E = 1 / (1 + 10^((B - A) / 400))}. After a game the rating moves by
 * {@code round(K * (S - E))}, where S is 1 for a win, 0.5 for a draw and 0 for a loss. Team games are zero-sum:
 * the away team moves by exactly the negative of the home team's change.
 */
public final class EloRating {
    /** PROPOSED: the rating every team and player starts a season with. */
    public static final int BASE_RATING = 1000;
    /** PROPOSED: the largest change one game can cause. */
    public static final int K_FACTOR = 32;
    /** PROPOSED: a new season keeps half of each rating's distance from the base. */
    public static final int DEFAULT_CARRY_OVER_PERCENT = 50;
    /** Ratings never drop below this floor. */
    public static final int MIN_RATING = 100;

    private EloRating() {
    }

    public enum Outcome {
        WIN(1.0), DRAW(0.5), LOSS(0.0);

        private final double score;

        Outcome(double score) {
            this.score = score;
        }

        public double score() {
            return score;
        }

        public Outcome opposite() {
            return switch (this) {
                case WIN -> LOSS;
                case DRAW -> DRAW;
                case LOSS -> WIN;
            };
        }

        public static Outcome of(int ownScore, int opponentScore) {
            if (ownScore > opponentScore) {
                return WIN;
            }
            return ownScore == opponentScore ? DRAW : LOSS;
        }
    }

    /** The probability-like expected score of a player rated {@code rating} against {@code opponent}. */
    public static double expected(int rating, int opponent) {
        return 1.0 / (1.0 + Math.pow(10.0, (opponent - rating) / 400.0));
    }

    /** The change for one side. Rounded half away from zero, so a change is symmetric for both sides. */
    public static int delta(int rating, int opponent, Outcome outcome) {
        double raw = K_FACTOR * (outcome.score() - expected(rating, opponent));
        long rounded = Math.round(Math.abs(raw));
        return (int) (raw < 0 ? -rounded : rounded);
    }

    /** The new rating, never below {@link #MIN_RATING}. */
    public static int apply(int rating, int delta) {
        return Math.max(MIN_RATING, rating + delta);
    }

    /**
     * Rating at the start of a new season: {@code base + round((previous - base) * carryOverPercent / 100)}.
     * 0 % is a full reset to the base, 100 % keeps the rating unchanged.
     */
    public static int carryOver(int previous, int base, int carryOverPercent) {
        if (carryOverPercent < 0 || carryOverPercent > 100) {
            throw new IllegalArgumentException("carryOverPercent must be between 0 and 100");
        }
        double kept = (previous - base) * (carryOverPercent / 100.0);
        long rounded = Math.round(Math.abs(kept));
        return base + (int) (kept < 0 ? -rounded : rounded);
    }
}
