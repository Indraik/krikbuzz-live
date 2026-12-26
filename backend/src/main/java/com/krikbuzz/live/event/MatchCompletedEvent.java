package com.krikbuzz.live.event;

public record MatchCompletedEvent(BallCommittedEvent lastBall, Long winnerTeamId, String result) {}
