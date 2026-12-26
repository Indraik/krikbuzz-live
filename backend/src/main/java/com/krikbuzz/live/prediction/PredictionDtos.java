package com.krikbuzz.live.prediction;

import java.util.List;

public final class PredictionDtos {
    private PredictionDtos() {}

    public enum Status { PENDING, SCORED, VOID }

    public record Request(int innings, int over, PredictionBucket bucket, Long sessionId) {}

    public record Receipt(long id, String matchId, long sessionId, int innings, int over, String bucket,
                          Integer pointsEarned, Status status) {}

    public record History(long id, int innings, int over, String bucket, Integer actualRuns,
                          String actualBucket, Integer pointsEarned, Status status) {
        static History from(PredictionRepository.HistoryRow row) {
            Integer runs = row.getActualRuns();
            Status state = row.getVoided() ? Status.VOID : row.getPointsEarned() == null ? Status.PENDING : Status.SCORED;
            return new History(row.getId(), row.getInnings(), row.getOverNumber(), row.getBucket(), runs,
                    runs == null ? null : PredictionBucket.fromRuns(runs).label(), row.getPointsEarned(), state);
        }
    }

    public record Personal(String matchId, Long sessionId, Integer innings, Integer eligibleOver,
                           boolean canPredict, History currentPrediction, int totalPoints, List<History> history) {}

    public record Entry(int rank, long userId, String name, long points, long correctPredictions, long totalPredictions) {}

    public record Leaderboard(String matchId, Long sessionId, List<Entry> leaderboard) {}
}
