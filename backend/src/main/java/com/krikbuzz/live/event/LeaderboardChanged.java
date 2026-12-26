package com.krikbuzz.live.event;

import com.krikbuzz.live.prediction.PredictionDtos.Leaderboard;

/** Internal ordering barrier only. The public leaderboard message has no ball sequence. */
public record LeaderboardChanged(long afterBall, Leaderboard snapshot) {}
