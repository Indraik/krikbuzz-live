package com.krikbuzz.live.ai;

import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.springframework.http.*;
import org.springframework.web.client.HttpClientErrorException;
import static org.junit.jupiter.api.Assertions.*;
import static com.krikbuzz.live.ai.AiProviderRouter.Feature.*;

class AiBudgetTest {
    @Test void exhaustedDailyAllowanceSkipsNetworkAndPreservesMinuteCapacity() {
        var attempts = new AtomicInteger();
        AiClient client = (p, d) -> { attempts.incrementAndGet(); return "ok"; };
        try (var router = new AiProviderRouter(List.of(client), 1000, 4,4,2,2,2,
                (provider, feature) -> feature != BACKGROUND)) {
            for (int i = 0; i < 5; i++) assertTrue(router.generate(BACKGROUND,"","",s -> s).isEmpty());
            assertTrue(router.generate(ASK,"","",s -> s).isPresent());
            assertTrue(router.generate(CHAT,"","",s -> s).isPresent());
            assertEquals(2, attempts.get());
        }
    }

    @Test void backgroundLeavesCapacityForQuestionsAndChat() {
        try (var router = new AiProviderRouter(List.of((p,d) -> "ok"), 1000, 4,4,1,1,1)) {
            assertTrue(router.generate(BACKGROUND,"","",s -> s).isPresent());
            assertTrue(router.generate(BACKGROUND,"","",s -> s).isPresent());
            assertTrue(router.generate(BACKGROUND,"","",s -> s).isEmpty());
            assertTrue(router.generate(ASK,"","",s -> s).isPresent());
            assertTrue(router.generate(ASK,"","",s -> s).isEmpty());
            assertTrue(router.generate(CHAT,"","",s -> s).isPresent());
            assertTrue(router.generate(CHAT,"","",s -> s).isEmpty());
            assertEquals(4L, router.counters().get("successful"));
        }
    }

    @Test void commentaryCannotConsumeLastBackgroundRequest() {
        try (var router = new AiProviderRouter(List.of((p,d) -> "ok"), 1000, 10,10,2,2,2)) {
            for (int i = 0; i < 4; i++) assertTrue(router.generate(BACKGROUND,"","",s -> s).isPresent());
            assertTrue(router.generate(BACKGROUND,"","",s -> s).isEmpty());
            assertTrue(router.generate(SUMMARY,"","",s -> s).isPresent());
            assertTrue(router.generate(SUMMARY,"","",s -> s).isEmpty());
        }
    }

    @Test void retryAfterSuppressesProviderAcrossFeatures() {
        var calls = new AtomicInteger();
        AiClient limited = (p,d) -> {
            calls.incrementAndGet();
            var headers = new HttpHeaders();
            headers.set("Retry-After", "120");
            throw HttpClientErrorException.create(HttpStatus.TOO_MANY_REQUESTS, "quota", headers, null, null);
        };
        try (var router = new AiProviderRouter(List.of(limited,(p,d) -> "secondary"), 1000)) {
            for (var f : List.of(BACKGROUND, CHAT, ASK))
                assertEquals("secondary", router.generate(f,"","",s -> s).orElseThrow());
            assertEquals(1, calls.get());
            assertEquals(1L, router.counters().get("rateLimited"));
        }
    }

    @Test void delayedBackgroundNeverOccupiesInteractiveWorkers() throws Exception {
        var started = new CountDownLatch(1);
        AiClient slow = (p,d) -> {
            if (p.equals("slow")) {
                started.countDown();
                try { new CountDownLatch(1).await(); }
                catch (InterruptedException ex) { Thread.currentThread().interrupt(); }
            }
            return "ok";
        };
        try (var router = new AiProviderRouter(List.of(slow), 1000,30,30,1,1,1);
             var callers = Executors.newVirtualThreadPerTaskExecutor()) {
            var request = callers.submit(() -> router.generate(BACKGROUND,"slow","",s -> s));
            assertTrue(started.await(3, TimeUnit.SECONDS));
            assertTrue(router.generate(CHAT,"","",s -> s).isPresent());
            assertTrue(router.generate(ASK,"","",s -> s).isPresent());
            assertTrue(request.get().isEmpty());
            assertEquals(1L, router.counters().get("timeouts"));
        }
    }
}
