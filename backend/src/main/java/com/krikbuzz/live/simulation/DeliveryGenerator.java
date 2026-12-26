package com.krikbuzz.live.simulation;

import com.krikbuzz.live.scoring.*;
import java.util.random.RandomGenerator;
import org.springframework.stereotype.Component;

@Component
public class DeliveryGenerator {
    private final RandomGenerator random;

    public DeliveryGenerator() {
        this(RandomGenerator.getDefault());
    }

    DeliveryGenerator(RandomGenerator random) {
        this.random = random;
    }

    public DeliveryOutcome next(boolean freeHit) {
        int roll = random.nextInt(100);
        if (roll < 3) return new DeliveryOutcome(0, ExtraType.WIDE, null);
        if (roll < 5) return new DeliveryOutcome(0, ExtraType.NO_BALL, null);
        if (roll < 10 && !freeHit) return new DeliveryOutcome(0, ExtraType.NONE, WicketType.BOWLED);
        int runs = roll < 35 ? 0 : roll < 70 ? 1 : roll < 80 ? 2 : roll < 81 ? 3 : roll < 94 ? 4 : 6;
        return new DeliveryOutcome(runs, ExtraType.NONE, null);
    }
}
