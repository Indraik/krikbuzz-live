package com.krikbuzz.live.simulation;

import com.krikbuzz.live.KrikbuzzLiveApplication;
import com.krikbuzz.live.notification.*;
import com.krikbuzz.live.scoring.*;
import java.net.URI;
import java.net.http.*;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.BooleanSupplier;
import org.junit.jupiter.api.*;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import static org.junit.jupiter.api.Assertions.*;

class PushIT {
    @Primary static class Outcomes extends DeliveryGenerator {
        boolean wicket;
        @Override public DeliveryOutcome next(boolean freeHit) {
            return new DeliveryOutcome(0, ExtraType.NONE, wicket ? WicketType.BOWLED : null);
        }
    }

    @Primary static class Provider implements PushTransport {
        final AtomicInteger calls = new AtomicInteger();
        final CountDownLatch release = new CountDownLatch(1);
        volatile int status = 201;
        @Override public int send(nl.martijndwars.webpush.HttpRequest request) throws Exception {
            if (calls.incrementAndGet() == 1 && !release.await(12, TimeUnit.SECONDS))
                throw new TimeoutException();
            return status;
        }
    }

    private final HttpClient client = HttpClient.newHttpClient();
    private final JsonMapper json = JsonMapper.builder().build();
    private String base;
    private static final String PATH = "/api/matches/demo/notifications/";
    private static final String ENDPOINT = "https://fcm.googleapis.com/fcm/send/synthetic-test";

    private JsonNode request(String path, String token, Object body, int expected) throws Exception {
        var builder = HttpRequest.newBuilder(URI.create(base + path)).timeout(Duration.ofSeconds(10));
        if (body != null) builder.header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofByteArray(json.writeValueAsBytes(body)));
        if (token != null) builder.header("Authorization", "Bearer " + token);
        var res = client.send(builder.build(), HttpResponse.BodyHandlers.ofString());
        assertEquals(expected, res.statusCode(), path);
        assertFalse(res.body().contains(ENDPOINT));
        return json.readTree(res.body());
    }

    private String signup(String name) throws Exception {
        return request("/api/auth/signup", null, Map.of("email", name + "@example.org", "name", name,
                "password", UUID.randomUUID().toString()), 201).get("token").asString();
    }

    private static void await(BooleanSupplier done) throws Exception {
        long until = System.nanoTime() + TimeUnit.SECONDS.toNanos(9);
        while (!done.getAsBoolean() && System.nanoTime() < until) Thread.sleep(40);
        assertTrue(done.getAsBoolean());
    }

    @Test @Timeout(120)
    void authenticatedOptInAndCommittedDeliveryOnly() throws Exception {
        var vapid = new PushTestKeys();
        var device = new PushTestKeys();
        try (client; var app = LiveSimulatorIT.startWith(new Class<?>[]{KrikbuzzLiveApplication.class,
                Outcomes.class, Provider.class}, false, "--krikbuzz.admin.email=", "--WEB_PUSH_ENABLED=true",
                "--VAPID_SUBJECT=mailto:test@example.org", "--VAPID_PUBLIC_KEY=" + vapid.pub,
                "--VAPID_PRIVATE_KEY=" + vapid.priv)) {
            base = "http://127.0.0.1:" + app.getEnvironment().getRequiredProperty("local.server.port");
            var db = app.getBean(JdbcTemplate.class);
            var repo = app.getBean(PushSubscriptionRepository.class);
            var keys = request("/api/notifications/vapid-public-key", null, null, 200);
            assertEquals(2, keys.size());
            assertTrue(keys.get("enabled").asBoolean() && vapid.pub.equals(keys.get("publicKey").asString()));
            String a = signup("PushFan"), b = signup("OtherFan");
            var endpoint = Map.of("endpoint", ENDPOINT);
            var pair = Map.of("p256dh", device.pub, "auth", device.auth);
            var body = Map.of("endpoint", ENDPOINT, "keys", pair);
            String subscribe = PATH + "subscribe", unsubscribe = PATH + "unsubscribe";
            request(subscribe, null, body, 401);
            request(unsubscribe, null, endpoint, 401);
            request(subscribe.replace("/demo/", "/missing/"), a, body, 404);
            request(subscribe, a, endpoint, 400);
            request(subscribe, a, Map.of("endpoint", ENDPOINT, "keys", pair, "title", "fake"), 400);
            request(subscribe, a, Map.of("endpoint", ENDPOINT, "keys", Map.of("p256dh","bad","auth",device.auth)), 400);
            request(subscribe, a, Map.of("endpoint", ENDPOINT, "keys", Map.of("p256dh",device.pub,"auth","bad")), 400);
            request(subscribe, a, Map.of("endpoint", "https://127.0.0.1/x", "keys", pair), 400);
            for (int i = 0; i < 2; i++)
                assertEquals("{\"subscribed\":true}", request(subscribe, a, body, 200).toString());
            request(subscribe, b, body, 409);
            request(unsubscribe, b, endpoint, 200);
            assertEquals(1, repo.count());
            assertEquals(1, db.queryForObject("select count(*) from push_match_opt_ins", Integer.class));

            var provider = app.getBean(Provider.class);
            var simulation = app.getBean(SimulationService.class);
            var generator = app.getBean(Outcomes.class);
            var seqs = new LinkedBlockingQueue<Long>();
            var socket = client.newWebSocketBuilder().buildAsync(URI.create(base.replace("http:", "ws:")
                    + "/ws?matchId=demo&since=0"), new WebSocket.Listener() {
                final StringBuilder buffer = new StringBuilder();
                public CompletionStage<?> onText(WebSocket ws, CharSequence text, boolean last) {
                    buffer.append(text);
                    if (last) {
                        var message = json.readTree(buffer.toString());
                        if ("ball".equals(message.get("type").asString())) seqs.add(message.get("seq").asLong());
                        buffer.setLength(0);
                    }
                    ws.request(1);
                    return null;
                }
            }).get(8,TimeUnit.SECONDS);
            try {
                simulation.advance("demo", true);
                generator.wicket = true;
                new TransactionTemplate(app.getBean(PlatformTransactionManager.class)).executeWithoutResult(tx -> {
                    assertTrue(simulation.advance("demo", true).wicket());
                    tx.setRollbackOnly();
                });
                assertEquals(1L, seqs.poll(4,TimeUnit.SECONDS));
                Thread.sleep(300);
                assertEquals(0, provider.calls.get());
                var wicket = simulation.advance("demo", true);
                assertEquals(2, wicket.seq());
                await(() -> provider.calls.get() == 1);
                var facts = repo.wicket("demo", wicket.sessionId(), 2).orElseThrow();
                assertEquals("Rohit Sharma", facts.getBatter());
                assertEquals("IND", facts.getTeam());
                generator.wicket = false;
                simulation.advance("demo", true);
                assertEquals(2L, seqs.poll(3,TimeUnit.SECONDS));
                assertEquals(3L, seqs.poll(3,TimeUnit.SECONDS));
                assertEquals(1, provider.release.getCount());
                provider.release.countDown();
                app.publishEvent(wicket);
                request("/api/matches/demo/balls?since=0", null, null, 200);
                Thread.sleep(400);
                assertEquals(1, provider.calls.get());
            } finally {
                provider.release.countDown();
                socket.abort();
            }
            generator.wicket = true;
            provider.status = 503;
            simulation.advance("demo", true);
            await(() -> provider.calls.get() == 3);
            Thread.sleep(700);
            assertEquals(3, provider.calls.get());
            assertEquals(1, repo.count());
            provider.status = 302;
            simulation.advance("demo", true);
            await(() -> provider.calls.get() == 4);
            assertEquals(1, repo.count());
            for (int status : List.of(410, 404)) {
                provider.status = status;
                simulation.advance("demo", true);
                await(() -> repo.count() == 0);
                request(subscribe, a, body, 200);
            }
            assertEquals(6, provider.calls.get());
            for (int i = 0; i < 2; i++)
                assertEquals("{\"subscribed\":false}", request(unsubscribe, a, endpoint, 200).toString());
            assertEquals(0, repo.count());
            simulation.advance("demo", true);
            Thread.sleep(300);
            assertEquals(6, provider.calls.get());
        }
    }
}
