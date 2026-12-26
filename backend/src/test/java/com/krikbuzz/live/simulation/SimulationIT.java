package com.krikbuzz.live.simulation;

import com.krikbuzz.live.TestKey;
import com.krikbuzz.live.event.*;
import com.krikbuzz.live.match.PlayStatus;
import com.krikbuzz.live.scoring.ScorecardService;
import java.net.URI;
import java.net.http.*;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.context.PayloadApplicationEvent;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import static org.junit.jupiter.api.Assertions.*;

@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class SimulationIT {
    private final String password = TestKey.key();
    private final HttpClient client = HttpClient.newHttpClient();
    private final JsonMapper json = JsonMapper.builder().build();
    private final List<Object> events = new CopyOnWriteArrayList<>();
    private ConfigurableApplicationContext app;
    private SimulationService simulation;
    private ScorecardService scores;
    private String base;

    @BeforeAll
    void start() {
        app = LiveSimulatorIT.start(false, "--krikbuzz.admin.email=operator@example.invalid",
                "--krikbuzz.admin.password=" + password, "--krikbuzz.admin.name=Operator");
        simulation = app.getBean(SimulationService.class);
        scores = app.getBean(ScorecardService.class);
        base = "http://127.0.0.1:" + app.getEnvironment().getRequiredProperty("local.server.port") + "/api/";
        app.addApplicationListener(e -> {
            if (e instanceof PayloadApplicationEvent<?> payload) events.add(payload.getPayload());
        });
    }

    @AfterAll
    void stop() {
        client.close();
        if (app != null) app.close();
    }

    private HttpRequest.Builder request(String path) {
        return HttpRequest.newBuilder(URI.create(base + path));
    }

    private JsonNode send(HttpRequest.Builder request, int expected) throws Exception {
        var response = client.send(request.build(), HttpResponse.BodyHandlers.ofString());
        assertEquals(expected, response.statusCode());
        return json.readTree(response.body());
    }

    private String token(boolean admin) throws Exception {
        var body = admin ? Map.of("email", "operator@example.invalid", "password", password)
                : Map.of("email", "viewer@example.invalid", "password", password, "name", "Viewer");
        return send(request(admin ? "auth/login" : "auth/signup").header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body))), admin ? 200 : 201)
                .get("token").asString();
    }

    @Test
    void publicSnapshotsAndAdminOnlyManualAdvance() throws Exception {
        String path = "matches/demo/simulate";
        long previous = scores.scorecard("demo").lastSeq();
        send(request(path).POST(HttpRequest.BodyPublishers.noBody()), 401);
        send(request(path).POST(HttpRequest.BodyPublishers.noBody()).header("Authorization", "Bearer " + token(false)), 403);
        var ball = send(request(path).POST(HttpRequest.BodyPublishers.noBody())
                .header("Authorization", "Bearer " + token(true)), 200);
        assertEquals(previous + 1, ball.get("seq").asLong());
        assertEquals("ball", ball.get("type").asString());
        var summary = send(request("matches"), 200).get(0);
        var card = send(request("matches/demo/scorecard"), 200);
        assertEquals(summary, card.get("match"));
        assertEquals(previous + 1, card.get("lastSeq").asLong());
        var replay = send(request("matches/demo/balls?since=" + previous), 200);
        assertEquals(1, replay.size());
        assertEquals(1, replay.get("balls").size());
        assertEquals(ball, replay.get("balls").get(0));
        assertEquals(previous + 1, send(request("matches/demo/balls"), 200).get("balls").size());
        send(request("matches/demo/balls?since=-1"), 400);
        send(request("matches/demo/balls?since=no"), 400);
        send(request("matches/unknown/balls"), 404);
        send(request("matches/unknown/scorecard"), 404);
    }

    @Test
    void rollbackSuppressesEventsAndSequenceChanges() {
        var before = scores.scorecard("demo");
        events.clear();
        new TransactionTemplate(app.getBean(PlatformTransactionManager.class)).executeWithoutResult(tx -> {
            simulation.advance("demo", true);
            assertTrue(events.isEmpty());
            tx.setRollbackOnly();
        });
        assertTrue(events.isEmpty());
        assertEquals(before, scores.scorecard("demo"));
    }

    @Test
    void simultaneousTicksClaimOneDeadline() throws Exception {
        var db = app.getBean(JdbcTemplate.class);
        db.update("UPDATE matches SET next_delivery_at = null WHERE id = 'demo'");
        long before = scores.scorecard("demo").lastSeq();
        events.clear();
        var gate = new CyclicBarrier(2);
        Callable<BallCommittedEvent> tick = () -> {
            gate.await();
            return simulation.advance("demo", false);
        };
        try (var executor = Executors.newFixedThreadPool(2)) {
            var one = executor.submit(tick);
            var two = executor.submit(tick);
            assertTrue((one.get() == null) != (two.get() == null));
        }
        assertEquals(before + 1, scores.scorecard("demo").lastSeq());
        assertEquals(1, events.stream().filter(BallCommittedEvent.class::isInstance).count());
        assertEquals(scores.replay("demo", before).getFirst(), events.getFirst());
    }

    @Test
    void acceleratedCyclesPreserveHistoryAndStatistics() {
        long cursor = scores.scorecard("demo").lastSeq();
        events.clear();
        for (int cycle = 0; cycle < 2; cycle++) {
            long first = cursor + 1;
            BallCommittedEvent ball;
            do {
                ball = simulation.advance("demo", true);
                assertEquals(++cursor, ball.seq());
                assertTrue(cursor - first < 500);
            } while (!(events.getLast() instanceof MatchCompletedEvent));
            var card = scores.scorecard("demo");
            assertNotNull(card.result());
            assertEquals(2, card.innings().size());
            assertEquals(card.innings().getFirst().runs() + 1, card.innings().getLast().target());
            for (var innings : card.innings()) {
                assertEquals(PlayStatus.COMPLETED, innings.status());
                assertEquals(innings.runs(), innings.extras() + innings.batting().stream()
                        .mapToInt(ScorecardService.Batting::runs).sum());
                assertEquals(innings.legalBalls(), innings.bowling().stream()
                        .mapToInt(ScorecardService.Bowling::legalBalls).sum());
                assertEquals(innings.wickets(), innings.bowling().stream()
                        .mapToInt(ScorecardService.Bowling::wickets).sum());
                assertTrue(innings.bowling().stream().allMatch(b -> b.legalBalls() <= 24));
            }
            System.out.printf("CYCLE session=%d through seq=%d result=%s%n", ball.sessionId(), cursor, card.result());
            var next = simulation.advance("demo", true);
            assertNotEquals(ball.sessionId(), next.sessionId());
            assertEquals(++cursor, next.seq());
            assertEquals(1, next.innings());
            assertEquals(1, next.over());
            assertEquals(1, next.deliveryNumber());
        }
        var replay = scores.replay("demo", 0);
        assertEquals(cursor, replay.size());
        for (int i = 0; i < replay.size(); i++) assertEquals(i + 1L, replay.get(i).seq());
        assertEquals(2, events.stream().filter(MatchCompletedEvent.class::isInstance).count());
        assertEquals(4, events.stream().filter(InningsCompletedEvent.class::isInstance).count());
        assertTrue(events.stream().anyMatch(OverCompletedEvent.class::isInstance));
    }
}
