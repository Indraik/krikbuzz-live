package com.krikbuzz.live.simulation;

import com.krikbuzz.live.KrikbuzzLiveApplication;
import com.krikbuzz.live.scoring.*;
import java.net.URI;
import java.net.http.*;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.Primary;
import tools.jackson.databind.JsonNode;
import static com.krikbuzz.live.ai.StructuredOutput.JSON;
import static org.junit.jupiter.api.Assertions.*;

/** Actual 2.5 s scheduler, TCP and PostgreSQL. Only the random delivery choice is scripted. */
class LivePredictionIT {
    @Primary
    static class Generator extends DeliveryGenerator {
        private int delivery;
        @Override public DeliveryOutcome next(boolean freeHit) {
            int runs = new int[]{-1,4,1,1,2,2,1}[delivery++ % 7];
            return runs < 0 ? new DeliveryOutcome(0, ExtraType.WIDE, null)
                    : new DeliveryOutcome(runs, ExtraType.NONE, null);
        }
    }

    private static final String MATCH = "/api/matches/demo/";
    private final HttpClient http = HttpClient.newHttpClient();
    private String base;

    private JsonNode request(String path, String token, Object body) throws Exception {
        var req = HttpRequest.newBuilder(URI.create(base + path)).timeout(java.time.Duration.ofSeconds(10));
        if (token != null) req.header("Authorization", "Bearer " + token);
        if (body != null) req.header("Content-Type","application/json")
                .POST(HttpRequest.BodyPublishers.ofString(JSON.writeValueAsString(body)));
        var response = http.send(req.build(), HttpResponse.BodyHandlers.ofString());
        assertEquals(body == null ? 200 : 201, response.statusCode(), path);
        return JSON.readTree(response.body());
    }

    @Test void scheduledSettlementMatchesReplayPersonalHistoryAndSocket() throws Exception {
        try (http; var app = LiveSimulatorIT.startWith(new Class<?>[]{
                KrikbuzzLiveApplication.class, Generator.class}, true)) {
            base = "http://127.0.0.1:" + app.getEnvironment().getRequiredProperty("local.server.port");
            var picks = List.of("0-5","6-10","11+");
            var tokens = new ArrayList<String>();
            var users = new ArrayList<Long>();
            var receipts = new ArrayList<Long>();
            for (int i = 0; i < picks.size(); i++) {
                var account = request("/api/auth/signup",null,Map.of("name","Fan" + i,
                        "email","settle" + i + "@example.invalid","password",UUID.randomUUID().toString()));
                assertEquals("FAN",account.get("user").get("role").asString());
                tokens.add(account.get("token").asString());
                users.add(account.get("user").get("id").asLong());
            }
            var deadline = Instant.now().plusSeconds(90);
            long since;
            do {
                Thread.sleep(150);
                since = request(MATCH + "scorecard",null,null).get("lastSeq").asLong();
                assertTrue(Instant.now().isBefore(deadline));
            } while (since % 7 != 1);
            var state = request(MATCH + "predictions/me",tokens.getFirst(),null);
            long session = state.get("sessionId").asLong();
            int innings = state.get("innings").asInt();
            int over = state.get("eligibleOver").asInt();
            for (int i = 0; i < picks.size(); i++) {
                var me = request(MATCH + "predictions/me",tokens.get(i),null);
                assertTrue(me.get("canPredict").asBoolean());
                assertEquals(over,me.get("eligibleOver").asInt());
                var receipt = request(MATCH + "predictions",tokens.get(i),Map.of(
                        "sessionId",session,"innings",innings,"over",over,"bucket",picks.get(i)));
                assertEquals("PENDING",receipt.get("status").asString());
                assertEquals(over,receipt.get("over").asInt());
                assertEquals(innings,receipt.get("innings").asInt());
                assertEquals(session,receipt.get("sessionId").asLong());
                assertEquals(picks.get(i),receipt.get("bucket").asString());
                assertTrue(receipt.get("pointsEarned").isNull());
                receipts.add(receipt.get("id").asLong());
                System.out.println("RECEIPT 201 " + receipt);
            }

            var frames = new LinkedBlockingQueue<JsonNode>();
            var socket = http.newWebSocketBuilder().buildAsync(URI.create(base.replace("http:", "ws:")
                    + "/ws?matchId=demo&since=" + since),new WebSocket.Listener() {
                private final StringBuilder buffer = new StringBuilder();
                public CompletionStage<?> onText(WebSocket ws, CharSequence text, boolean last) {
                    buffer.append(text);
                    if (last) {
                        frames.add(JSON.readTree(buffer.toString()));
                        buffer.setLength(0);
                    }
                    ws.request(1);
                    return null;
                }
            }).join();
            try {
                int legal = 0;
                long cursor = since;
                JsonNode update;
                while (true) {
                    assertTrue(Instant.now().isBefore(deadline));
                    var event = frames.poll(12,TimeUnit.SECONDS);
                    assertNotNull(event);
                    if ("ball".equals(event.get("type").asString())) {
                        assertEquals(++cursor,event.get("seq").asLong());
                        assertEquals(session,event.get("sessionId").asLong());
                        if (event.get("innings").asInt() == innings && event.get("over").asInt() == over
                                && event.get("legal").asBoolean()) legal++;
                    } else if ("leaderboard".equals(event.get("type").asString())) {
                        assertEquals(6,legal);
                        update = event;
                        break;
                    }
                }
                var board = request(MATCH + "leaderboard",null,null);
                assertEquals(session,board.get("sessionId").asLong());
                assertEquals("demo",update.get("matchId").asString());
                assertEquals(session,update.get("sessionId").asLong());
                assertEquals(board.get("leaderboard"),update.get("leaderboard"));
                assertEquals(3,board.get("leaderboard").size());
                System.out.println("SOCKET after seq=" + cursor + " " + update);
                var totals = new ArrayList<Integer>();
                for (var ball : request(MATCH + "balls?since=" + since,null,null).get("balls")) {
                    if (ball.get("sessionId").asLong() == session && ball.get("innings").asInt() == innings
                            && ball.get("over").asInt() == over)
                        totals.add(ball.get("runs").asInt() + ball.get("extras").asInt());
                }
                int actual = totals.stream().mapToInt(Integer::intValue).sum();
                assertEquals(List.of(1,4,1,1,2,2,1),totals);
                int index = actual <= 5 ? 0 : actual <= 10 ? 1 : 2;
                for (int i = 0; i < tokens.size(); i++) {
                    int points = i == index ? 10 : Math.abs(i - index) == 1 ? 3 : 0;
                    var me = request(MATCH + "predictions/me",tokens.get(i),null);
                    assertEquals(1,me.get("history").size());
                    var row = me.get("history").get(0);
                    assertEquals(receipts.get(i),row.get("id").asLong());
                    assertEquals("SCORED",row.get("status").asString());
                    assertEquals(actual,row.get("actualRuns").asInt());
                    assertEquals(picks.get(index),row.get("actualBucket").asString());
                    assertTrue(row.get("pointsEarned").isIntegralNumber());
                    assertEquals(points,row.get("pointsEarned").asInt());
                    assertEquals(points,me.get("totalPoints").asInt());
                    var entry = update.get("leaderboard").get(2-i);
                    assertEquals(users.get(i),entry.get("userId").asLong());
                    assertEquals(1,entry.get("totalPredictions").asInt());
                    assertEquals(points,entry.get("points").asInt());
                    System.out.println("SETTLED replay=" + totals + " " + row);
                }
            } finally { socket.abort(); }
        }
    }
}
