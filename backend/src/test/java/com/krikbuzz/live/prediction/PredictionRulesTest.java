package com.krikbuzz.live.prediction;

import com.krikbuzz.live.match.PlayStatus;
import com.krikbuzz.live.scoring.Innings;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import static com.krikbuzz.live.prediction.PredictionBucket.*;
import static org.junit.jupiter.api.Assertions.*;

class PredictionRulesTest {
    @ParameterizedTest
    @CsvSource({"0,0-5", "5,0-5", "6,6-10", "10,6-10", "11,11+"})
    void boundaries(int runs, String expected) {
        assertEquals(expected, fromRuns(runs).label());
    }

    @Test
    void allNineScores() {
        var buckets = new PredictionBucket[]{ZERO_TO_FIVE, SIX_TO_TEN, ELEVEN_PLUS};
        int[][] expected = {{10, 3, 0}, {3, 10, 3}, {0, 3, 10}};
        for (int pick = 0; pick < 3; pick++) {
            for (int actual = 0; actual < 3; actual++) {
                assertEquals(expected[pick][actual], buckets[pick].pointsAgainst(buckets[actual]));
            }
        }
    }

    @Test
    void onlyNextPhysicalOverIsEligible() {
        var frame = new Innings();
        frame.setStatus(PlayStatus.RUNNING);
        assertEquals(1, PredictionService.eligibleOver(frame, 20));
        frame.setDeliveriesInOver(1);
        assertEquals(2, PredictionService.eligibleOver(frame, 20));
        frame.setLegalBalls(61);
        assertEquals(12, PredictionService.eligibleOver(frame, 20));
        frame.setLegalBalls(66);
        frame.setDeliveriesInOver(0);
        assertEquals(12, PredictionService.eligibleOver(frame, 20));
        frame.setLegalBalls(114);
        assertEquals(20, PredictionService.eligibleOver(frame, 20));
        frame.setDeliveriesInOver(1);
        assertNull(PredictionService.eligibleOver(frame, 20));
        frame.setStatus(PlayStatus.COMPLETED);
        assertNull(PredictionService.eligibleOver(frame, 50));
    }
}
