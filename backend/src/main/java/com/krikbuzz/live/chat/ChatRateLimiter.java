package com.krikbuzz.live.chat;

public interface ChatRateLimiter {
    /** Zero admits one attempt. Otherwise return whole seconds until retry. */
    int acquire(long userId, String matchId);
}
