package com.krikbuzz.live.event;

public record OverCompletedEvent(BallCommittedEvent lastBall) {}
