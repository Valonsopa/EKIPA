package app.ekipa.api.tournament;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Pure tournament-draw functions (AC-16): groups, round robins and knockout brackets. The same input always gives
 * the same draw. Lists of teams are always given best seed first.
 */
public final class Brackets {
    private Brackets() {
    }

    /** A pairing; {@code away} is null when {@code home} has a bye. */
    public record Pairing<T>(T home, T away) {
        public boolean isBye() {
            return away == null;
        }
    }

    /**
     * Snake seeding into groups: seeds 1..g go to groups A..g, seeds g+1..2g go back from the last group to A, and
     * so on. With 8 teams in 2 groups: A = 1, 4, 5, 8 and B = 2, 3, 6, 7.
     */
    public static <T> List<List<T>> snakeGroups(List<T> seeded, int groupCount) {
        if (groupCount < 1) {
            throw new IllegalArgumentException("groupCount must be at least 1");
        }
        List<List<T>> groups = new ArrayList<>();
        for (int g = 0; g < groupCount; g++) {
            groups.add(new ArrayList<>());
        }
        for (int i = 0; i < seeded.size(); i++) {
            int row = i / groupCount;
            int column = i % groupCount;
            groups.get(row % 2 == 0 ? column : groupCount - 1 - column).add(seeded.get(i));
        }
        return groups;
    }

    /** Group label for a zero-based group index: A, B, C ... */
    public static String groupLabel(int index) {
        return String.valueOf((char) ('A' + index));
    }

    /**
     * Round robin with the circle method: every team meets every other team once. With an odd number of teams one
     * team rests in each round (its bye is not a fixture). The first team stays in place; the rest rotate. Home and
     * away alternate for the fixed team so nobody is always at home.
     */
    public static <T> List<List<Pairing<T>>> roundRobin(List<T> teams) {
        List<T> circle = new ArrayList<>(teams);
        if (circle.size() % 2 == 1) {
            circle.add(null);
        }
        int n = circle.size();
        List<List<Pairing<T>>> rounds = new ArrayList<>();
        for (int round = 0; round < n - 1; round++) {
            List<Pairing<T>> pairings = new ArrayList<>();
            for (int i = 0; i < n / 2; i++) {
                T first = circle.get(i);
                T second = circle.get(n - 1 - i);
                if (first == null || second == null) {
                    continue;
                }
                boolean swap = i == 0 && round % 2 == 1;
                pairings.add(swap ? new Pairing<>(second, first) : new Pairing<>(first, second));
            }
            rounds.add(pairings);
            // Keep circle[0] fixed and rotate the others one place clockwise.
            T last = circle.remove(n - 1);
            circle.add(1, last);
        }
        return rounds;
    }

    /** The smallest power of two that is at least {@code teams} (and at least 2). */
    public static int bracketSize(int teams) {
        int size = 2;
        while (size < teams) {
            size *= 2;
        }
        return size;
    }

    /**
     * Standard bracket order of seeds for a bracket of {@code size} (a power of two): 1 and 2 can only meet in
     * the final, 1-4 and 2-3 only in the semi-finals, and so on. For 8: 1, 8, 4, 5, 2, 7, 3, 6.
     */
    public static List<Integer> seedOrder(int size) {
        if (size < 2 || Integer.bitCount(size) != 1) {
            throw new IllegalArgumentException("size must be a power of two");
        }
        List<Integer> order = new ArrayList<>(List.of(1, 2));
        while (order.size() < size) {
            int nextSize = order.size() * 2;
            List<Integer> next = new ArrayList<>(nextSize);
            for (int seed : order) {
                next.add(seed);
                next.add(nextSize + 1 - seed);
            }
            order = next;
        }
        return order;
    }

    /**
     * First knockout round for teams in seed order. Missing seeds (beyond the number of teams) become byes, which
     * always fall to the best seeds; two byes never meet. The better seed is the home team.
     */
    public static <T> List<Pairing<T>> knockoutFirstRound(List<T> seeded) {
        if (seeded.size() < 2) {
            throw new IllegalArgumentException("A knockout needs at least two teams");
        }
        List<Integer> order = seedOrder(bracketSize(seeded.size()));
        List<Pairing<T>> pairings = new ArrayList<>();
        for (int i = 0; i < order.size(); i += 2) {
            int first = order.get(i);
            int second = order.get(i + 1);
            int better = Math.min(first, second);
            int worse = Math.max(first, second);
            pairings.add(new Pairing<>(seeded.get(better - 1), worse <= seeded.size() ? seeded.get(worse - 1) : null));
        }
        return pairings;
    }

    /** Number of knockout rounds for a bracket of {@code size}: 2 -> 1, 4 -> 2, 8 -> 3. */
    public static int rounds(int size) {
        return Integer.numberOfTrailingZeros(size);
    }

    /**
     * Knockout seeds from final group tables (each best first): all group winners in group order, then all
     * runners-up in group order, and so on. With two groups this pairs A1 v B2 and B1 v A2.
     */
    public static <T> List<T> knockoutQualifiers(List<List<T>> groupTables, int advancePerGroup) {
        List<T> qualifiers = new ArrayList<>();
        for (int place = 0; place < advancePerGroup; place++) {
            for (List<T> table : groupTables) {
                if (place < table.size()) {
                    qualifiers.add(table.get(place));
                }
            }
        }
        return Collections.unmodifiableList(qualifiers);
    }

    /** The slot in the next round that the winner of {@code slot} moves to (both one-based). */
    public static int nextSlot(int slot) {
        return (slot + 1) / 2;
    }

    /** True when the winner of {@code slot} becomes the home team of the next-round fixture. */
    public static boolean advancesAsHome(int slot) {
        return slot % 2 == 1;
    }
}
