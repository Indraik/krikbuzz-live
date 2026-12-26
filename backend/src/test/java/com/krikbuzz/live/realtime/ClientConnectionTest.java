package com.krikbuzz.live.realtime;

import com.krikbuzz.live.event.BallCommittedEvent;
import com.krikbuzz.live.event.LeaderboardChanged;
import com.krikbuzz.live.prediction.PredictionDtos.Leaderboard;
import com.krikbuzz.live.prediction.PredictionDtos.Entry;
import com.krikbuzz.live.scoring.ExtraType;
import java.io.IOException;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;
import org.junit.jupiter.api.*;
import org.springframework.web.socket.*;
import tools.jackson.databind.json.JsonMapper;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ClientConnectionTest {
    private final ReplayService replay = mock(ReplayService.class);
    private final JsonMapper json = JsonMapper.builder().findAndAddModules().build();
    private final MatchConnectionRegistry registry = new MatchConnectionRegistry(replay, json);
    private final BallBroadcastListener events = new BallBroadcastListener(registry, json);

    @AfterEach
    void shutdown() {
        registry.shutdown();
    }

    private BallCommittedEvent ball(long seq) {
        return new BallCommittedEvent("ball", "demo", 1L, seq, 1, 1, (int) seq, null, null, null, 0, 0,
                ExtraType.NONE, false, null, true, 0, 0, (int) seq, "0.1", 0, Instant.EPOCH);
    }

    private WebSocketSession socket(String id) {
        var session = mock(WebSocketSession.class);
        when(session.getId()).thenReturn(id);
        when(session.isOpen()).thenReturn(true);
        when(session.getAttributes()).thenReturn(Map.of("matchId", "demo"));
        return session;
    }

    @Test
    void standingsCannotAdvanceBallCursorOrReplaceANewerReset() throws Exception {
        var session = socket("standings");
        var sent = new LinkedBlockingQueue<tools.jackson.databind.JsonNode>();
        when(replay.highWater("demo")).thenReturn(Optional.of(0L));
        doAnswer(call -> {
            TextMessage message = call.getArgument(0);
            sent.add(json.readTree(message.getPayload()));
            return null;
        }).when(session).sendMessage(any());
        registry.register(session, "demo", 0);
        var listener = new LeaderboardBroadcastListener(registry, json);
        var prior = new LeaderboardChanged(1, new Leaderboard("demo", 1L,
                List.of(new Entry(1, 3, "Fan", 10, 1, 1))));
        listener.broadcast(prior);
        events.broadcast(ball(1));
        assertEquals(1, sent.poll(5, TimeUnit.SECONDS).get("seq").asInt());
        var update = sent.poll(5, TimeUnit.SECONDS);
        assertEquals("leaderboard", update.get("type").asString());
        assertFalse(update.has("seq"));
        assertEquals(10, update.get("leaderboard").get(0).get("points").asInt());
        listener.broadcast(new LeaderboardChanged(2, new Leaderboard("demo", 2L, List.of())));
        listener.broadcast(prior);
        events.broadcast(ball(2));
        assertEquals(2, sent.poll(5, TimeUnit.SECONDS).get("seq").asInt());
        var reset = sent.poll(5, TimeUnit.SECONDS);
        assertEquals(2, reset.get("sessionId").asInt());
        assertTrue(reset.get("leaderboard").isEmpty());
        listener.broadcast(prior);
        events.broadcast(ball(3));
        assertEquals(3, sent.poll(5, TimeUnit.SECONDS).get("seq").asInt());
    }

    @Test
    void bufferedDuplicatesAndLateEventsCannotOvertakeReplay() throws Exception {
        var entered = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var received = new LinkedBlockingQueue<Long>();
        var session = socket("first");
        when(replay.highWater("demo")).thenReturn(Optional.of(3L));
        when(replay.page("demo", 0, 3)).thenReturn(List.of(ball(1), ball(2)));
        when(replay.page("demo", 2, 3)).thenReturn(List.of(ball(3)));
        when(replay.page("demo", 5, 6)).thenReturn(List.of(ball(6)));
        var writing = new AtomicBoolean();
        doAnswer(call -> {
            assertTrue(writing.compareAndSet(false, true));
            TextMessage message = call.getArgument(0);
            long seq = json.readTree(message.getPayload()).get("seq").asLong();
            if (seq == 1) {
                entered.countDown();
                assertTrue(release.await(5, TimeUnit.SECONDS));
            }
            received.add(seq);
            writing.set(false);
            return null;
        }).when(session).sendMessage(any());
        registry.register(session, "demo", 0);
        assertTrue(entered.await(5, TimeUnit.SECONDS));
        for (long seq : new long[]{5, 3, 4, 5, 2}) events.broadcast(ball(seq));
        release.countDown();
        for (long seq = 1; seq <= 5; seq++) assertEquals(seq, received.poll(5, TimeUnit.SECONDS));
        events.broadcast(ball(7));
        assertEquals(6L, received.poll(5, TimeUnit.SECONDS));
        assertEquals(7L, received.poll(5, TimeUnit.SECONDS));
        events.broadcast(ball(6));
        events.broadcast(ball(8));
        assertEquals(8L, received.poll(5, TimeUnit.SECONDS));
        verify(replay).page("demo", 5, 6);
        registry.disconnect(session, CloseStatus.NORMAL);
        assertEquals(0, registry.activeCount());
    }

    @Test
    void registeredBeforeHighWaterAndNoReplayForCurrentCursor() throws Exception {
        var blocked = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        when(replay.highWater("demo")).thenAnswer(i -> {
            blocked.countDown();
            assertTrue(release.await(5, TimeUnit.SECONDS));
            return Optional.of(7L);
        });
        var session = socket("current");
        registry.register(session, "demo", 7);
        assertTrue(blocked.await(5, TimeUnit.SECONDS));
        events.broadcast(ball(8));
        release.countDown();
        verify(session, timeout(5000)).sendMessage(any(TextMessage.class));
        verify(replay, never()).page(anyString(), anyLong(), anyLong());
    }

    @Test
    void slowWriterIsolatedAndClosedOnOverflow() throws Exception {
        var slow = socket("slow");
        var fast = socket("fast");
        var entered = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        when(replay.highWater("demo")).thenReturn(Optional.of(0L));
        doAnswer(call -> {
            entered.countDown();
            release.await(5, TimeUnit.SECONDS);
            return null;
        }).when(slow).sendMessage(any());
        registry.register(slow, "demo", 0);
        registry.register(fast, "demo", 0);
        events.broadcast(ball(1));
        assertTrue(entered.await(5, TimeUnit.SECONDS));
        verify(fast, timeout(3000)).sendMessage(any(TextMessage.class));
        registry.disconnect(fast, CloseStatus.NORMAL);
        for (int i = 2; i <= ClientConnection.MAX_PENDING + 1; i++) events.broadcast(ball(i));
        release.countDown();
        verify(slow, timeout(5000)).close(CloseStatus.SESSION_NOT_RELIABLE);
        verify(slow, times(1)).sendMessage(any());
    }

    @Test
    void failedSendAndMissingGapCloseInsteadOfSkipping() throws Exception {
        when(replay.highWater("demo")).thenReturn(Optional.of(0L));
        var failed = socket("failed");
        doThrow(new IOException()).when(failed).sendMessage(any());
        registry.register(failed, "demo", 0);
        events.broadcast(ball(1));
        verify(failed, timeout(5000)).close(CloseStatus.SERVER_ERROR);
        var gap = socket("gap");
        registry.register(gap, "demo", 0);
        events.broadcast(ball(2));
        verify(gap, timeout(5000)).close(CloseStatus.SERVER_ERROR);
        verify(gap, never()).sendMessage(any());
    }

    @Test
    void shutdownAndTransportErrorsRemoveSessions() throws Exception {
        when(replay.highWater(anyString())).thenReturn(Optional.of(0L));
        var other = socket("other");
        var demo = socket("demo");
        registry.register(other, "another", 0);
        registry.register(demo, "demo", 0);
        events.broadcast(ball(1));
        verify(demo, timeout(5000)).sendMessage(any());
        new MatchWebSocketHandler(registry).handleTransportError(demo, new IOException());
        assertEquals(1, registry.activeCount());
        registry.shutdown();
        verify(other, never()).sendMessage(any());
        verify(other).close(CloseStatus.GOING_AWAY);
        assertEquals(0, registry.activeCount());
    }
}
