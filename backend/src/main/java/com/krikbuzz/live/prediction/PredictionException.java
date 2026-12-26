package com.krikbuzz.live.prediction;

import org.springframework.http.HttpStatus;

public class PredictionException extends RuntimeException {
    final HttpStatus status;
    final String code;

    PredictionException(HttpStatus status, String code, String message) {
        super(message);
        this.status = status;
        this.code = code;
    }

    static PredictionException invalid() {
        return new PredictionException(HttpStatus.BAD_REQUEST, "INVALID_PREDICTION",
                "Use a valid innings, over and bucket (0-5, 6-10 or 11+).");
    }

    static PredictionException missing() {
        return new PredictionException(HttpStatus.NOT_FOUND, "MATCH_NOT_FOUND", "Match not found.");
    }

    static PredictionException duplicate() {
        return new PredictionException(HttpStatus.CONFLICT, "DUPLICATE_PREDICTION",
                "You already predicted this over.");
    }
}
