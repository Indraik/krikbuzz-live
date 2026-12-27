package com.krikbuzz.live.notification;

import com.krikbuzz.live.event.BallCommittedEvent;
import com.krikbuzz.live.scoring.CricketScoringEngine;
import jakarta.annotation.PreDestroy;
import java.io.IOException;
import java.time.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.LongAdder;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

@Component
final class WicketNotifications {
    record Alert(String type, String matchId, long sessionId, long seq, String title,
                 String body, String url, String tag) {}

    private final PushSubscriptionRepository devices;
    private final WebPushSettings settings;
    private final PushTransport transport;
    private final JsonMapper json = JsonMapper.builder().build();
    private final LongAdder dropped = new LongAdder();
    private final ThreadPoolExecutor dispatcher = pool("wicket-dispatch-", 1, 32);
    private final ThreadPoolExecutor senders = pool("wicket-send-", 4, 256);

    WicketNotifications(PushSubscriptionRepository devices, WebPushSettings settings, PushTransport transport) {
        this.devices = devices;
        this.settings = settings;
        this.transport = transport;
    }

    private ThreadPoolExecutor pool(String name, int size, int capacity) {
        return new ThreadPoolExecutor(size, size, 0, TimeUnit.SECONDS, new ArrayBlockingQueue<>(capacity),
                Thread.ofPlatform().daemon().name(name, 0).factory(), (task, pool) -> dropped.increment());
    }

    // SimulationService publishes only in afterCommit. Replay never publishes ball events.
    @EventListener public void committed(BallCommittedEvent ball) {
        if (settings.enabled() && ball.wicket()) dispatcher.execute(() -> {
            try { dispatch(ball); }
            catch (Exception failed) { dropped.increment(); }
        });
    }

    private void dispatch(BallCommittedEvent ball) {
        Instant deadline = ball.timestamp().plusSeconds(60);
        String match = ball.matchId();
        long seq = ball.seq();
        var facts = devices.wicket(match, ball.sessionId(), seq).orElse(null);
        if (facts == null) return;
        String body = "%s dismissed! %s %d/%d (%s)".formatted(facts.getBatter(), facts.getTeam(),
                facts.getRuns(), facts.getWickets(), CricketScoringEngine.overs(facts.getLegal()));
        var payload = json.writeValueAsBytes(new Alert("wicket", match, ball.sessionId(), seq,
                "WICKET! Krikbuzz Live", body, "/", "wicket-" + match + "-" + seq));
        long after = 0;
        while (Instant.now().isBefore(deadline) && !dispatcher.isShutdown()) {
            var ids = devices.candidates(match, seq, after);
            for (long id : ids) {
                senders.execute(() -> deliver(id, match, seq, payload, deadline));
                after = id;
            }
            if (ids.size() < 64) break;
        }
    }

    private void deliver(long id, String match, long seq, byte[] payload, Instant deadline) {
        try {
            if (devices.claim(id, match, seq) != 1) return;
            for (int attempt = 0; attempt < 2; attempt++) {
                var device = devices.active(id, match, seq).orElse(null);
                int ttl = (int) Duration.between(Instant.now(), deadline).toSeconds();
                if (ttl <= 0 || device == null || !PushEndpoint.trusted(device.endpoint())) return;
                var request = settings.signer.prepare(device, payload, ttl);
                int status;
                try { status = transport.send(request); }
                catch (IOException unavailable) { status = 503; }
                if (status == 404 || status == 410) {
                    devices.expire(id, device.auth(), device.publicKey());
                    return;
                }
                if (status >= 200 && status < 300) return;
                if (attempt > 0 || !(status == 408 || status == 429 || status >= 500 && status < 600)) {
                    dropped.increment();
                    return;
                }
                Thread.sleep(status == 429 ? 3000 : 500);
            }
        } catch (InterruptedException stopped) {
            Thread.currentThread().interrupt();
        } catch (Exception failed) {
            // Provider and persistence exceptions may contain credentials or endpoint URLs.
            dropped.increment();
        }
    }

    @PreDestroy void close() {
        dispatcher.shutdownNow();
        senders.shutdownNow();
    }
}
