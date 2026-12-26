package com.krikbuzz.live.event;

import com.krikbuzz.live.scoring.*;
import com.krikbuzz.live.team.Player;
import java.time.Instant;
import java.time.temporal.ChronoUnit;

public record BallCommittedEvent(String type, String matchId, long sessionId, long seq, int innings,
        int over, int deliveryNumber, Participant striker, Participant nonStriker, Participant bowler,
        int runs, int extras, ExtraType extraType, boolean wicket, WicketType wicketType, boolean legal,
        int totalRuns, int totalWickets, int legalBalls, String overs, double currentRunRate, Instant timestamp) {

    public record Participant(long id, String name) {
        public static Participant of(Player player) {
            return player == null ? null : new Participant(player.getId(), player.getName());
        }
    }

    public static BallCommittedEvent from(Ball ball) {
        int legal = ball.getLegalBallCountAfter();
        return new BallCommittedEvent("ball", ball.getMatch().getId(), ball.getInnings().getSession().getId(),
                ball.getSeq(), ball.getInnings().getInningsNumber(), ball.getOverNumber(), ball.getDeliveryNumber(),
                Participant.of(ball.getStriker()), Participant.of(ball.getNonStriker()), Participant.of(ball.getBowler()),
                ball.getBatterRuns(), ball.getExtraRuns(), ball.getExtraType(), ball.isWicket(), ball.getWicketType(),
                ball.isLegal(), ball.getScoreAfter(), ball.getWicketsAfter(), legal, CricketScoringEngine.overs(legal),
                CricketScoringEngine.rate(ball.getScoreAfter(), legal), ball.getCreatedAt().truncatedTo(ChronoUnit.MICROS));
    }
}
