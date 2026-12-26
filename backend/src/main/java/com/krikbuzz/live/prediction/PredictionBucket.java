package com.krikbuzz.live.prediction;

public enum PredictionBucket {
    ZERO_TO_FIVE("0-5", 0),
    SIX_TO_TEN("6-10", 1),
    ELEVEN_PLUS("11+", 2);

    private final String label;
    private final int rank;

    PredictionBucket(String label, int rank) {
        this.label = label;
        this.rank = rank;
    }

    public String label() {
        return label;
    }

    public static PredictionBucket parse(String label) {
        for (var bucket : values()) {
            if (bucket.label.equals(label)) return bucket;
        }
        throw new IllegalArgumentException("Invalid prediction bucket");
    }

    public static PredictionBucket fromRuns(int runs) {
        if (runs < 0) throw new IllegalArgumentException("Negative runs");
        return runs <= 5 ? ZERO_TO_FIVE : runs <= 10 ? SIX_TO_TEN : ELEVEN_PLUS;
    }

    public int pointsAgainst(PredictionBucket actual) {
        return switch (Math.abs(rank - actual.rank)) {
            case 0 -> 10;
            case 1 -> 3;
            default -> 0;
        };
    }
}
