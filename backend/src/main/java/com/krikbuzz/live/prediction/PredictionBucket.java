package com.krikbuzz.live.prediction;

public enum PredictionBucket {
    ZERO_TO_FIVE("0-5"),
    SIX_TO_TEN("6-10"),
    ELEVEN_PLUS("11+");

    private final String label;

    PredictionBucket(String label) {
        this.label = label;
    }

    public String label() {
        return label;
    }
}
