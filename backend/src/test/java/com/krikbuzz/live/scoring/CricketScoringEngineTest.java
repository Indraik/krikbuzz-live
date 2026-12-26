package com.krikbuzz.live.scoring;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import static com.krikbuzz.live.scoring.CricketScoringEngine.*;
import static com.krikbuzz.live.scoring.ExtraType.*;
import static org.junit.jupiter.api.Assertions.*;

class CricketScoringEngineTest {
    private final State start = new State(0, 0, 0, 0, 1, 2, 3, false);
    private final DeliveryOutcome wide = new DeliveryOutcome(0, WIDE, null);
    private final DeliveryOutcome noBall = new DeliveryOutcome(0, NO_BALL, null);
    private final DeliveryOutcome wicket = new DeliveryOutcome(0, NONE, WicketType.BOWLED);

    private DeliveryOutcome hit(int runs) { return new DeliveryOutcome(runs, NONE, null); }

    @ParameterizedTest
    @ValueSource(ints = {0, 1, 2, 3, 4, 6})
    void runsAndEnds(int runs) {
        var state = apply(start, hit(runs), null).state();
        assertEquals(runs, state.runs());
        assertEquals(1, state.legalBalls());
        assertEquals(runs % 2 == 1 ? 2 : 1, state.striker());
        assertEquals(runs % 2 == 1 ? 1 : 2, state.nonStriker());
    }

    @Test
    void penaltiesDoNotRotateAndFreeHitSurvivesWide() {
        var state = apply(start, noBall, null).state();
        assertTrue(state.freeHit());
        assertEquals(1, state.striker());
        var second = apply(state, wide, null).state();
        assertEquals(2, second.runs());
        assertEquals(0, second.legalBalls());
        assertEquals(1, second.striker());
        assertTrue(second.freeHit());
        assertThrows(IllegalArgumentException.class, () -> apply(second, wicket, null));
        assertFalse(apply(second, hit(0), null).state().freeHit());
        var withSingle = apply(start, new DeliveryOutcome(1, NO_BALL, null), null).state();
        assertEquals(2, withSingle.runs());
        assertEquals(2, withSingle.striker());
    }

    @Test
    void wicketReplacesStrikerAndTenthEndsInnings() {
        var first = apply(start, wicket, null);
        assertEquals(3, first.state().striker());
        assertEquals(4, first.state().nextBatter());
        assertEquals(1, first.state().wickets());
        var state = first.state();
        for (int i = 2; i <= 10; i++) {
            var result = apply(state, wicket, null);
            assertEquals(i == 10, result.finished());
            state = result.state();
        }
        assertEquals(12, state.nextBatter());
    }

    @Test
    void sixthLegalBallChangesEndsAndResetsPhysicalCount() {
        var five = new State(10, 0, 5, 5, 1, 2, 3, false);
        var illegal = apply(five, wide, null);
        assertFalse(illegal.overComplete());
        assertEquals(5, illegal.state().legalBalls());
        var sixth = apply(illegal.state(), hit(0), null);
        assertTrue(sixth.overComplete());
        assertEquals(7, sixth.delivery());
        assertEquals(1, sixth.over());
        assertEquals(2, sixth.state().striker());
        var next = apply(sixth.state(), hit(0), null);
        assertEquals(1, next.delivery());
        assertEquals(2, next.over());
        assertEquals(1, apply(five, hit(1), null).state().striker());
        assertEquals(2, apply(five, wicket, null).state().striker());
        assertEquals(3, apply(five, wicket, null).state().nonStriker());
    }

    @Test
    void ratesUseLegalBalls() {
        assertEquals("15.2", overs(92));
        assertEquals(120 * 6.0 / 92, rate(120, 92));
        assertEquals(0, rate(3, 0));
    }

    @Test
    void fullT20AndBowlingLimits() {
        var state = start;
        int[] oversByBowler = new int[5];
        int last = -1;
        for (int i = 0; i < 120; i++) {
            if (i % 6 == 0) {
                int index = bowlerIndex(i / 6, 5);
                assertNotEquals(last, index);
                assertTrue(++oversByBowler[index] <= 4);
                last = index;
            }
            var result = apply(state, hit(1), null);
            assertEquals(i == 119, result.finished());
            state = result.state();
        }
        assertEquals(120, state.legalBalls());
        assertThrows(IllegalArgumentException.class, () -> bowlerIndex(0, 4));
    }

    @Test
    void chaseStopsImmediatelyEvenOnAWide() {
        assertEquals(151, target(150));
        assertTrue(apply(start, hit(6), 5).finished());
        var result = apply(start, wide, 1);
        assertTrue(result.finished());
        assertEquals(0, result.state().legalBalls());
        assertEquals(Verdict.CHASE, verdict(151, 151));
        assertEquals(Verdict.TIE, verdict(150, 151));
        assertEquals(Verdict.DEFENCE, verdict(149, 151));
    }
}
