package com.krikbuzz.live.scoring;

import static com.krikbuzz.live.scoring.ExtraType.*;

public record DeliveryOutcome(int runs, ExtraType extra, WicketType wicket) {
    public DeliveryOutcome {
        if (runs < 0 || runs > 6 || runs == 5 || extra == null
                || (extra != NONE && extra != WIDE && extra != NO_BALL)
                || (extra == WIDE && runs != 0)
                || (wicket != null && (wicket != WicketType.BOWLED || extra != NONE || runs != 0))) {
            throw new IllegalArgumentException("Unsupported delivery");
        }
    }

    public boolean legal() { return extra == NONE; }
    public int extras() { return legal() ? 0 : 1; }
    public boolean out() { return wicket != null; }
}
