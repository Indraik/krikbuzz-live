package com.krikbuzz.live.prediction;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

@Converter
public class PredictionBucketConverter implements AttributeConverter<PredictionBucket, String> {
    @Override
    public String convertToDatabaseColumn(PredictionBucket bucket) {
        return bucket == null ? null : bucket.label();
    }

    @Override
    public PredictionBucket convertToEntityAttribute(String label) {
        if (label == null) {
            return null;
        }
        for (PredictionBucket bucket : PredictionBucket.values()) {
            if (bucket.label().equals(label)) {
                return bucket;
            }
        }
        throw new IllegalArgumentException("Invalid prediction bucket");
    }
}
