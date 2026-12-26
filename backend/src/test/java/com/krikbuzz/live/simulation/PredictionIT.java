package com.krikbuzz.live.simulation;

import com.krikbuzz.live.TestKey;
import com.krikbuzz.live.event.LeaderboardChanged;
import com.krikbuzz.live.match.MatchRepository;
import com.krikbuzz.live.prediction.PredictionService;
import com.krikbuzz.live.scoring.*;
import java.net.URI;
import java.net.http.*;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.context.PayloadApplicationEvent;
import org.springframework.context.annotation.Primary;
import com.krikbuzz.live.KrikbuzzLiveApplication;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import static com.krikbuzz.live.scoring.ExtraType.*;
import static org.junit.jupiter.api.Assertions.*;

@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class PredictionIT {
    @Primary
    static class ScriptedGenerator extends DeliveryGenerator {
        DeliveryOutcome outcome;
        @Override public DeliveryOutcome next(boolean freeHit) { return outcome; }
    }

    private static final DeliveryOutcome DOT = new DeliveryOutcome(0, NONE, null);
    private static final DeliveryOutcome WICKET = new DeliveryOutcome(0, NONE, WicketType.BOWLED);
    private final HttpClient http = HttpClient.newHttpClient();
    private final JsonMapper json = JsonMapper.builder().build();
    private final String password = TestKey.key();
    private final List<LeaderboardChanged> updates = new CopyOnWriteArrayList<>();
    private ConfigurableApplicationContext app;
    private String base;
    private String a, b, c;
    private long session;
    private JdbcTemplate db;
    private TransactionTemplate tx;

    private void start() {
        app = LiveSimulatorIT.startWith(new Class<?>[]{KrikbuzzLiveApplication.class, ScriptedGenerator.class}, false);
        db = app.getBean(JdbcTemplate.class);
        tx = new TransactionTemplate(app.getBean(PlatformTransactionManager.class));
        base = "http://127.0.0.1:" + app.getEnvironment().getRequiredProperty("local.server.port") + "/api/";
        app.addApplicationListener(e -> {
            if (e instanceof PayloadApplicationEvent<?> payload && payload.getPayload() instanceof LeaderboardChanged board) {
                updates.add(board);
            }
        });
    }

    @BeforeAll
    void setup() throws Exception {
        start();
        a = account("a", true);
        b = account("b", true);
        c = account("c", true);
    }

    @AfterAll
    void stop() {
        http.close();
        if (app != null) app.close();
    }

    private JsonNode call(String path, String token, String body, int expected) throws Exception {
        var request = HttpRequest.newBuilder(URI.create(base + path));
        if (body != null) request.header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString(body));
        if (token != null) request.header("Authorization", "Bearer " + token);
        var result = http.send(request.build(), HttpResponse.BodyHandlers.ofString());
        assertEquals(expected, result.statusCode(), path);
        var data = json.readTree(result.body());
        if (expected >= 400) assertTrue(data.has("code"), result.body());
        return data;
    }

    private String account(String name, boolean signup) throws Exception {
        var body = new HashMap<>(Map.of("email", name + "@example.invalid", "password", password));
        if (signup) body.put("name", name);
        return call(signup ? "auth/signup" : "auth/login", null, json.writeValueAsString(body),
                signup ? 201 : 200).get("token").asString();
    }

    private String pick(int innings, int over, String bucket) {
        return json.writeValueAsString(Map.of("innings", innings, "over", over, "bucket", bucket));
    }

    private JsonNode submit(String token, String body, int status) throws Exception {
        return call("matches/demo/predictions", token, body, status);
    }

    private JsonNode me() throws Exception {
        return call("matches/demo/predictions/me", a, null, 200);
    }

    private JsonNode board() throws Exception {
        return call("matches/demo/leaderboard", null, null, 200);
    }

    private void ball(DeliveryOutcome outcome) {
        app.getBean(ScriptedGenerator.class).outcome = outcome;
        app.getBean(SimulationService.class).advance("demo", true);
    }

    @Test @Order(1)
    void validationEligibilityAndJwtIdentity() throws Exception {
        assertTrue(board().get("leaderboard").isEmpty());
        assertTrue(me().get("eligibleOver").isNull());
        String valid = pick(1, 1, "0-5");
        submit(null, valid, 401);
        call("matches/demo/predictions/me", null, null, 401);
        call("matches/unknown/predictions", a, valid, 404);
        call("matches/unknown/leaderboard", null, null, 404);
        submit(a, valid, 409);
        app.getBean(SimulationService.class).prepareDemo();
        session = me().get("sessionId").asLong();
        assertEquals(1, me().get("eligibleOver").asInt());
        for (var invalid : List.of("{}", "{", pick(1, 0, "0-5"), pick(1, 21, "0-5"), pick(1, 1, "11"),
                valid.replace("}", ",\"userId\":2}"), valid.replace("}", ",\"pointsEarned\":10}"))) {
            submit(a, invalid, 400);
        }
        assertEquals("WRONG_INNINGS", submit(a, pick(2, 1, "0-5"), 409).get("code").asString());
        assertEquals("FUTURE_OVER", submit(a, pick(1, 3, "0-5"), 409).get("code").asString());
        submit(a, valid.replace("}", ",\"sessionId\":9999}"), 409);
        var receipt = submit(a, valid, 201);
        assertEquals("PENDING", receipt.get("status").asString());
        assertTrue(receipt.get("pointsEarned").isNull());
        assertFalse(me().get("canPredict").asBoolean());
        assertEquals(receipt.get("id"), me().get("currentPrediction").get("id"));
        assertEquals("DUPLICATE_PREDICTION", submit(a, valid, 409).get("code").asString());
    }

    @Test @Order(2)
    void duplicateRaceAndWideLock() throws Exception {
        String body = pick(1, 1, "6-10");
        var gate = new CyclicBarrier(2);
        Callable<Integer> send = () -> {
            gate.await();
            var request = HttpRequest.newBuilder(URI.create(base + "matches/demo/predictions"))
                    .header("Authorization", "Bearer " + b).header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(body)).build();
            return http.send(request, HttpResponse.BodyHandlers.discarding()).statusCode();
        };
        try (var pool = Executors.newFixedThreadPool(2)) {
            var left = pool.submit(send);
            var right = pool.submit(send);
            assertEquals(List.of(201, 409), List.of(left.get(), right.get()).stream().sorted().toList());
        }
        submit(c, body, 201);
        ball(new DeliveryOutcome(0, WIDE, null));
        assertEquals(2, me().get("eligibleOver").asInt());
        assertEquals("OVER_LOCKED", submit(a, body, 409).get("code").asString());
        submit(a, pick(1, 2, "11+"), 201);
    }

    @Test @Order(3)
    void atomicSettlementIncludesExtrasAndOrdersTies() throws Exception {
        ball(new DeliveryOutcome(0, NO_BALL, null));
        ball(new DeliveryOutcome(4, NONE, null));
        for (int i = 0; i < 4; i++) ball(DOT);
        updates.clear();
        tx.executeWithoutResult(status -> {
            ball(DOT);
            status.setRollbackOnly();
        });
        assertTrue(updates.isEmpty());
        assertTrue(board().get("leaderboard").isEmpty());
        ball(DOT);
        assertEquals(1, updates.size());
        assertEquals(2, me().get("eligibleOver").asInt());
        var history = me().get("history").get(0);
        assertEquals(6, history.get("actualRuns").asInt());
        assertEquals("6-10", history.get("actualBucket").asString());
        assertEquals(3, history.get("pointsEarned").asInt());
        var ranking = board().get("leaderboard");
        assertEquals(3, ranking.size());
        assertEquals("b", ranking.get(0).get("name").asString());
        assertEquals("c", ranking.get(1).get("name").asString());
        assertEquals(10, ranking.get(0).get("points").asInt());
        assertEquals(3, ranking.get(2).get("rank").asInt());
        assertFalse(ranking.toString().contains("email"));
        submit(a, pick(1, 1, "0-5"), 409);
        tx.executeWithoutResult(status -> {
            var frame = app.getBean(InningsRepository.class).findBySessionIdAndInningsNumber(session, 1).orElseThrow();
            assertNull(app.getBean(PredictionService.class).settle(frame, 1, false));
        });
        assertEquals(ranking, board().get("leaderboard"));
    }

    @Test @Order(4)
    void firstDeliveryWinsRaceEvenWhenNoBall() throws Exception {
        try (var pool = Executors.newSingleThreadExecutor()) {
            Future<JsonNode> result = tx.execute(status -> {
                app.getBean(MatchRepository.class).findByIdForUpdate("demo").orElseThrow();
                ball(new DeliveryOutcome(0, NO_BALL, null));
                var waiting = pool.submit(() -> submit(b, pick(1, 2, "0-5"), 409));
                long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(8);
                // Observe the blocked SELECT FOR UPDATE in this isolated database.
                while (db.queryForObject("""
                    select count(*) from pg_locks where not granted
                      and pg_backend_pid() = any(pg_blocking_pids(pid))
                    """, Integer.class) == 0) {
                    assertTrue(System.nanoTime() < deadline, "Submission did not wait for match lock");
                }
                return waiting;
            });
            assertEquals("OVER_LOCKED", result.get().get("code").asString());
        }
        assertEquals(3, me().get("eligibleOver").asInt());
        for (int i = 0; i < 6; i++) ball(DOT);
        var zero = me().get("history").get(1);
        assertEquals(0, zero.get("pointsEarned").asInt());
        assertEquals("SCORED", zero.get("status").asString());
        assertEquals(1, zero.get("actualRuns").asInt());
    }

    @Test @Order(5)
    void restartPartialFinalOverAndVoid() throws Exception {
        submit(a, pick(1, 3, "0-5"), 201);
        var before = me();
        app.close();
        start();
        a = account("a", false);
        assertEquals(before, me());
        ball(WICKET);
        submit(a, pick(1, 4, "0-5"), 201);
        for (int i = 0; i < 6; i++) ball(WICKET);
        submit(a, pick(1, 5, "0-5"), 201);
        for (int i = 0; i < 3; i++) ball(WICKET);
        var mine = me();
        assertEquals(2, mine.get("innings").asInt());
        assertEquals(1, mine.get("eligibleOver").asInt());
        var partial = mine.get("history").get(3);
        assertEquals(0, partial.get("actualRuns").asInt());
        assertEquals(10, partial.get("pointsEarned").asInt());
        var unused = mine.get("history").get(4);
        assertEquals("VOID", unused.get("status").asString());
        assertTrue(unused.get("pointsEarned").isNull());
        assertTrue(unused.get("actualRuns").isNull());
        assertEquals(23, mine.get("totalPoints").asInt());
        assertEquals(4, board().get("leaderboard").get(0).get("totalPredictions").asInt());
        submit(a, pick(1, 5, "6-10"), 409);
    }

    @Test @Order(7)
    void moreExactPicksBreakEqualPointsBeforeUserId() {
        tx.executeWithoutResult(status -> {
            var current = app.getBean(ScorecardService.class).scorecard("demo").match().sessionId();
            db.update("""
                insert into predictions(user_id, innings_id, over_number, bucket, points_earned, scored_at)
                select u.id, i.id, n, '0-5', case when u.name = 'a' then 3 else 10 end, now()
                from users u cross join innings i cross join generate_series(1,10) n
                where i.session_id = ? and (u.name = 'a' or n <= 3)
                """, current);
            var rows = app.getBean(PredictionService.class).leaderboard("demo").leaderboard();
            assertEquals(List.of("b", "c", "a"), rows.stream().map(row -> row.name()).toList());
            assertTrue(rows.stream().allMatch(row -> row.points() == 30));
            status.setRollbackOnly();
        });
    }

    @Test @Order(8)
    void fullTwentyOverInningsAndSessionReset() throws Exception {
        // Session two has one dot already. Both teams now bat the full 120 legal balls.
        var state = me();
        long current = state.get("sessionId").asLong();
        assertEquals(2, state.get("eligibleOver").asInt());
        submit(a, pick(1,2,"0-5"),201);
        for (int i = 1; i < 120; i++) ball(DOT);
        assertEquals(2, me().get("innings").asInt());
        assertEquals(10, me().get("totalPoints").asInt());
        submit(a, pick(2,1,"11+"),201);
        for (int i = 0; i < 120; i++) ball(DOT);
        var result = me();
        assertEquals(2,result.get("history").size());
        assertEquals(0,result.get("history").get(1).get("pointsEarned").asInt());
        assertEquals("SCORED",result.get("history").get(1).get("status").asString());
        var row = board().get("leaderboard").get(0);
        assertEquals(2,row.get("totalPredictions").asInt());
        assertEquals(10,row.get("points").asInt());
        var scorecard = call("matches/demo/scorecard",null,null,200);
        assertEquals("COMPLETED",scorecard.get("match").get("status").asString());
        assertEquals(2,scorecard.get("innings").size());
        for (var frame : scorecard.get("innings")) assertEquals(120,frame.get("legalBalls").asInt());
        ball(DOT);
        assertNotEquals(current,me().get("sessionId").asLong());
        assertTrue(me().get("history").isEmpty());
        assertTrue(board().get("leaderboard").isEmpty());
        System.out.println("PREDICTION full innings 120+120 session=" + current + " points=10+0 reset=" + me().get("sessionId"));
    }

    @Test @Order(6)
    void combinesInningsAndResetsOnRollover() throws Exception {
        submit(a, pick(2, 1, "6-10").replace("}", ",\"sessionId\":" + session + "}"), 201);
        ball(new DeliveryOutcome(6, NONE, null));
        ball(new DeliveryOutcome(2, NONE, null));
        assertEquals(33, me().get("totalPoints").asInt());
        assertTrue(me().get("eligibleOver").isNull());
        var top = board().get("leaderboard").get(0);
        assertEquals(33, top.get("points").asInt());
        assertEquals(3, top.get("correctPredictions").asInt());
        assertEquals(5, top.get("totalPredictions").asInt());
        submit(a, pick(2, 2, "0-5"), 409);
        updates.clear();
        ball(DOT);
        assertNotEquals(session, board().get("sessionId").asLong());
        assertTrue(board().get("leaderboard").isEmpty());
        assertTrue(me().get("history").isEmpty());
        assertEquals(0, me().get("totalPoints").asInt());
        assertEquals(1, updates.size());
        assertTrue(updates.getFirst().snapshot().leaderboard().isEmpty());
        assertEquals("STALE_SESSION", submit(a, pick(1, 2, "0-5").replace("}", ",\"sessionId\":" + session + "}"),
                409).get("code").asString());
        assertEquals(8, db.queryForObject("select count(*) from predictions", Integer.class));
        System.out.println("PREDICTION persisted, settled, voided and reset across restart and rollover");
    }
}
