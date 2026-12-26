package com.krikbuzz.live.simulation;

import com.krikbuzz.live.event.BallCommittedEvent;
import com.krikbuzz.live.realtime.MatchConnectionRegistry;
import com.krikbuzz.live.realtime.MatchWebSocketHandler;
import com.krikbuzz.live.scoring.ScorecardService;
import java.net.URI;
import java.net.http.*;
import java.util.Map;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class WebSocketIT {
    private final HttpClient http = HttpClient.newHttpClient();
    private final JsonMapper json = JsonMapper.builder().build();
    private ConfigurableApplicationContext app;
    private MatchConnectionRegistry registry;
    private SimulationService simulation;
    private String host;

    @BeforeAll
    void start() {
        app = LiveSimulatorIT.start(false);
        host = "127.0.0.1:" + app.getEnvironment().getRequiredProperty("local.server.port");
        registry = app.getBean(MatchConnectionRegistry.class);
        simulation = app.getBean(SimulationService.class);
    }

    @AfterAll
    void stop() {
        http.close();
        if (app != null) app.close();
    }

    private class Fan implements WebSocket.Listener {
        private final BlockingQueue<String> messages = new LinkedBlockingQueue<>();
        private final StringBuilder text = new StringBuilder();

        @Override
        public CompletionStage<?> onText(WebSocket socket, CharSequence part, boolean last) {
            text.append(part);
            if (last) {
                if ("ball".equals(json.readTree(text.toString()).get("type").asString())) {
                    messages.add(text.toString());
                }
                text.setLength(0);
            }
            socket.request(1);
            return null;
        }

        String next() throws InterruptedException {
            String value = messages.poll(10, TimeUnit.SECONDS);
            assertNotNull(value, "Timed out waiting for delivery");
            return value;
        }
    }

    private WebSocket open(String query, Fan fan) throws Exception {
        return http.newWebSocketBuilder().buildAsync(URI.create("ws://" + host + "/ws?" + query), fan)
                .get(10, TimeUnit.SECONDS);
    }

    private void awaitCount(int count) throws Exception {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
        while (registry.activeCount() != count && System.nanoTime() < deadline) Thread.sleep(10);
        assertEquals(count, registry.activeCount());
    }

    private void reject(String query, int status) {
        var failure = assertThrows(ExecutionException.class, () -> open(query, new Fan()));
        var handshake = assertInstanceOf(WebSocketHandshakeException.class, failure.getCause());
        assertEquals(status, handshake.getResponse().statusCode());
    }

    @Test
    @Order(1)
    void validatesUpgradeAndOrigin() throws Exception {
        reject("since=0", 400);
        reject("matchId=absent", 404);
        reject("matchId=demo&matchId=demo", 400);
        for (String value : new String[]{"", "-1", "1.2", "xyz", "0&since=1", "9223372036854775808"}) {
            reject("matchId=demo&since=" + value, 400);
        }
        reject("matchId=demo&since=1", 409);
        var uri = URI.create("ws://" + host + "/ws?matchId=demo");
        var denied = assertThrows(ExecutionException.class, () -> http.newWebSocketBuilder()
                .header("Origin", "https://denied.invalid").buildAsync(uri, new Fan()).get(10, TimeUnit.SECONDS));
        assertEquals(403, ((WebSocketHandshakeException) denied.getCause()).getResponse().statusCode());
        var socket = http.newWebSocketBuilder().header("Origin", "http://localhost:5173")
                .buildAsync(uri, new Fan()).get(10, TimeUnit.SECONDS);
        awaitCount(1);
        socket.sendClose(1000, "done").join();
        awaitCount(0);
    }

    @Test
    @Order(2)
    void realCommitDuringBlockedReplayAndRollbackAreOrdered() throws Exception {
        var first = simulation.advance("demo", true);
        var session = mock(WebSocketSession.class);
        when(session.isOpen()).thenReturn(true);
        when(session.getId()).thenReturn("gated");
        when(session.getAttributes()).thenReturn(Map.of("matchId", "demo", "since", 0L));
        var entered = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var sent = new LinkedBlockingQueue<String>();
        doAnswer(call -> {
            TextMessage message = call.getArgument(0);
            entered.countDown();
            assertTrue(release.await(5, TimeUnit.SECONDS));
            if ("ball".equals(json.readTree(message.getPayload()).get("type").asString())) sent.add(message.getPayload());
            return null;
        }).when(session).sendMessage(any());
        var handler = app.getBean(MatchWebSocketHandler.class);
        handler.afterConnectionEstablished(session);
        try {
            assertTrue(entered.await(5, TimeUnit.SECONDS));
            var second = simulation.advance("demo", true);
            release.countDown();
            assertEquals(first, json.readValue(sent.poll(5, TimeUnit.SECONDS), BallCommittedEvent.class));
            assertEquals(second, json.readValue(sent.poll(5, TimeUnit.SECONDS), BallCommittedEvent.class));
            var tx = new TransactionTemplate(app.getBean(PlatformTransactionManager.class));
            tx.executeWithoutResult(status -> {
                simulation.advance("demo", true);
                status.setRollbackOnly();
            });
            assertTrue(sent.isEmpty());
            var third = simulation.advance("demo", true);
            assertEquals(second.seq() + 1, third.seq());
            assertEquals(third, json.readValue(sent.poll(5, TimeUnit.SECONDS), BallCommittedEvent.class));
        } finally {
            release.countDown();
            handler.afterConnectionClosed(session, org.springframework.web.socket.CloseStatus.NORMAL);
        }
        awaitCount(0);
    }

    @Test
    @Order(3)
    void realReconnectAcrossBothBoundariesMatchesRestAndContinuesLive() throws Exception {
        var scores = app.getBean(ScorecardService.class);
        var fan = new Fan();
        var socket = open("matchId=demo", fan);
        awaitCount(1);
        long cut = scores.scorecard("demo").lastSeq();
        for (long seq = 1; seq <= cut; seq++) assertEquals(seq, json.readTree(fan.next()).get("seq").asLong());
        var live = simulation.advance("demo", true);
        assertEquals(live, json.readValue(fan.next(), BallCommittedEvent.class));
        cut = live.seq();
        socket.sendClose(1000, "reconnect").join();
        awaitCount(0);
        boolean chase = false;
        BallCommittedEvent current;
        do {
            current = simulation.advance("demo", true);
            if (current.innings() == 2) chase = true;
            assertTrue(current.seq() - cut < 500);
        } while (current.sessionId() == live.sessionId());
        assertTrue(chase);

        var resumed = new Fan();
        var next = open("matchId=demo&since=" + cut, resumed);
        awaitCount(1);
        var following = simulation.advance("demo", true);
        var request = HttpRequest.newBuilder(URI.create("http://" + host + "/api/matches/demo/balls?since=" + cut)).build();
        var response = http.send(request, HttpResponse.BodyHandlers.ofString());
        assertEquals(200, response.statusCode());
        JsonNode balls = json.readTree(response.body()).get("balls");
        assertEquals(following.seq() - cut, balls.size());
        for (var expected : balls) assertEquals(expected, json.readTree(resumed.next()));
        var last = simulation.advance("demo", true);
        assertEquals(last, json.readValue(resumed.next(), BallCommittedEvent.class));
        System.out.printf("BOUNDARY cut=%d replay=%d end=%d%n", cut, balls.size(), last.seq());
        next.sendClose(1000, "done").join();
        awaitCount(0);
    }
}
