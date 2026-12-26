package com.krikbuzz.live.scoring;

/** Pure T20 rules. Batter numbers are one-based lineup positions. */
public final class CricketScoringEngine {
    private CricketScoringEngine() {}

    public record State(int runs, int wickets, int legalBalls, int deliveriesInOver,
                        int striker, int nonStriker, int nextBatter, boolean freeHit) {}

    public record Result(State state, int over, int delivery, boolean overComplete, boolean finished) {}

    public enum Verdict { CHASE, DEFENCE, TIE }

    public static Result apply(State before, DeliveryOutcome ball, Integer target) {
        if (before.freeHit && ball.out()) {
            throw new IllegalArgumentException("Bowled is invalid on a free hit");
        }
        int runs = before.runs + ball.runs() + ball.extras();
        int wickets = before.wickets + (ball.out() ? 1 : 0);
        int legal = before.legalBalls + (ball.legal() ? 1 : 0);
        boolean over = ball.legal() && legal % 6 == 0;
        boolean done = wickets == 10 || legal == 120 || (target != null && runs >= target);
        int striker = before.striker;
        int partner = before.nonStriker;
        int next = before.nextBatter;
        if (ball.out()) {
            striker = done ? 0 : next++;
        }
        // A completed single and a change of ends cancel one another.
        if ((ball.runs() % 2 == 1) != over) {
            int swap = partner;
            partner = striker;
            striker = swap;
        }
        boolean freeHit = ball.extra() == ExtraType.NO_BALL || (before.freeHit && !ball.legal());
        int physical = before.deliveriesInOver + 1;
        var after = new State(runs, wickets, legal, over ? 0 : physical, striker, partner, next, freeHit);
        return new Result(after, before.legalBalls / 6 + 1, physical, over, done);
    }

    public static int bowlerIndex(int completedOvers, int eligible) {
        if (eligible < 5) throw new IllegalArgumentException("T20 requires five eligible bowlers");
        return completedOvers % eligible;
    }

    public static String overs(int legal) { return legal / 6 + "." + legal % 6; }
    public static double rate(int runs, int balls) { return balls == 0 ? 0 : runs * 6.0 / balls; }
    public static int target(int firstRuns) { return firstRuns + 1; }

    public static Verdict verdict(int runs, int target) {
        if (runs >= target) return Verdict.CHASE;
        return runs == target - 1 ? Verdict.TIE : Verdict.DEFENCE;
    }
}
