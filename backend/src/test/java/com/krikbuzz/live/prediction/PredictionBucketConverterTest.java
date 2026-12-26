package com.krikbuzz.live.prediction;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class PredictionBucketConverterTest {
    private final PredictionBucketConverter converter = new PredictionBucketConverter();

    @Test
    void roundTripsOnlyTheCompetitionLabels() {
        String[] labels = {"0-5", "6-10", "11+"};
        assertEquals(labels.length, PredictionBucket.values().length);
        for (PredictionBucket bucket : PredictionBucket.values()) {
            String label = labels[bucket.ordinal()];
            assertEquals(label, converter.convertToDatabaseColumn(bucket));
            assertSame(bucket, converter.convertToEntityAttribute(label));
        }
    }

    @Test
    void rejectsNonCanonicalValues() {
        for (String label : new String[]{"", "0–5", "6-10 ", "11", "ELEVEN_PLUS"}) {
            assertThrows(IllegalArgumentException.class, () -> converter.convertToEntityAttribute(label));
        }
    }

    @Test
    void preservesNullWithoutChoosingABucket() {
        assertNull(converter.convertToDatabaseColumn(null));
        assertNull(converter.convertToEntityAttribute(null));
    }
}
