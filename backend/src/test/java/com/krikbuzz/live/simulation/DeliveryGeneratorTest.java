package com.krikbuzz.live.simulation;

import java.util.Random;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class DeliveryGeneratorTest {
    @Test
    void seededGenerationIsRepeatableAndProtectsFreeHits() {
        var first = new DeliveryGenerator(new Random(42));
        var second = new DeliveryGenerator(new Random(42));
        for (int i = 0; i < 1000; i++) {
            boolean freeHit = i % 2 == 0;
            var outcome = first.next(freeHit);
            assertEquals(outcome, second.next(freeHit));
            if (freeHit) assertFalse(outcome.out());
        }
    }
}
