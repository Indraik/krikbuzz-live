package com.krikbuzz.live.chat;

import java.time.Clock;
import java.time.Instant;
import java.util.concurrent.*;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class SlidingWindowLimiterTest {
    @Test void rollingBoundaryAndIndependentScopes() {
        Clock clock = mock(Clock.class);
        Instant start = Instant.EPOCH;
        when(clock.instant()).thenReturn(start);
        var limiter = new SlidingWindowLimiter(clock);
        assertEquals(0, limiter.acquire(1, "demo"));
        when(clock.instant()).thenReturn(start.plusMillis(1500));
        for (int i = 0; i < 4; i++) assertEquals(0, limiter.acquire(1, "demo"));
        assertEquals(9, limiter.acquire(1, "demo"));
        assertEquals(0, limiter.acquire(2, "demo"));
        assertEquals(0, limiter.acquire(1, "other"));
        when(clock.instant()).thenReturn(start.plusSeconds(10).minusNanos(1));
        assertEquals(1, limiter.acquire(1, "demo"));
        when(clock.instant()).thenReturn(start.plusSeconds(10));
        assertEquals(0, limiter.acquire(1, "demo"));
        assertEquals(2, limiter.acquire(1, "demo"));
        when(clock.instant()).thenReturn(start.plusSeconds(20));
        assertEquals(0, limiter.acquire(1, "demo"));
    }

    @Test void concurrentRequestsAdmitExactlyFive() throws Exception {
        var limiter = new SlidingWindowLimiter(Clock.fixed(Instant.EPOCH, java.time.ZoneOffset.UTC));
        var gate = new CountDownLatch(1);
        try (var threads = Executors.newVirtualThreadPerTaskExecutor()) {
            var attempts = IntStream.range(0, 100).mapToObj(i -> threads.submit(() -> {
                gate.await();
                return limiter.acquire(7, "demo");
            })).toList();
            gate.countDown();
            int allowed = 0;
            for (var attempt : attempts) if (attempt.get() == 0) allowed++;
            assertEquals(5, allowed);
        }
    }
}
