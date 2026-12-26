package com.krikbuzz.live.chat;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.LinkedHashMap;
import org.springframework.stereotype.Component;

@Component
final class SlidingWindowLimiter implements ChatRateLimiter {
    private record Key(long userId, String matchId) {}
    private final LinkedHashMap<Key, ArrayDeque<Instant>> windows = new LinkedHashMap<>();
    private final Clock clock;
    private static final int CAPACITY = 50_000;

    SlidingWindowLimiter() {
        this(Clock.systemUTC());
    }

    SlidingWindowLimiter(Clock clock) {
        this.clock = clock;
    }

    @Override
    public synchronized int acquire(long userId, String matchId) {
        Instant now = clock.instant();
        Instant cutoff = now.minusSeconds(10);
        // Admission moves a key to the tail, so wholly expired windows form a prefix.
        while (!windows.isEmpty() && !windows.firstEntry().getValue().getLast().isAfter(cutoff)) {
            windows.pollFirstEntry();
        }
        var key = new Key(userId, matchId);
        var times = windows.get(key);
        if (times == null) {
            if (windows.size() >= CAPACITY) return retry(now, windows.firstEntry().getValue().getLast());
            times = new ArrayDeque<>(5);
        }
        while (!times.isEmpty() && !times.getFirst().isAfter(cutoff)) times.removeFirst();
        if (times.size() == 5) return retry(now, times.getFirst());
        times.addLast(now);
        windows.putLast(key, times);
        return 0;
    }

    private int retry(Instant now, Instant oldest) {
        return (int) Math.ceil(Duration.between(now, oldest.plusSeconds(10)).toNanos() / 1e9);
    }
}
