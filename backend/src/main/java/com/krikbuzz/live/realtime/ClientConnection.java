package com.krikbuzz.live.realtime;

import java.io.IOException;
import java.util.ArrayDeque;
import java.util.TreeMap;
import java.util.concurrent.TimeUnit;
import org.springframework.web.socket.*;
import tools.jackson.databind.ObjectMapper;

/** One writer owns the cursor and all socket I/O. Producers only hold the mailbox monitor. */
final class ClientConnection {
    static final int MAX_PENDING = 256;
    static final long SEND_TIMEOUT_MS = 3000;
    private static final long PING_INTERVAL = TimeUnit.SECONDS.toNanos(20);
    private final WebSocketSession socket;
    private final String matchId;
    private final ReplayService replay;
    private final ObjectMapper json;
    private final TreeMap<Long, TextMessage> pending = new TreeMap<>();
    private final ArrayDeque<TextMessage> chats = new ArrayDeque<>();
    private record Update(long after, TextMessage frame) {}
    private final ArrayDeque<Update> updates = new ArrayDeque<>();
    private long cursor;
    private long boardAfter = -1;
    private TextMessage latestBoard;
    private volatile CloseStatus closing;
    private volatile boolean awaitingPong;
    private long nextPing = System.nanoTime() + PING_INTERVAL;

    ClientConnection(WebSocketSession socket, String matchId, long since, ReplayService replay, ObjectMapper json) {
        this.socket = socket;
        this.matchId = matchId;
        this.cursor = since;
        this.replay = replay;
        this.json = json;
    }

    synchronized void offer(long seq, TextMessage message) {
        if (closing != null || seq <= cursor || pending.containsKey(seq)) return;
        if (pending.size() >= MAX_PENDING) {
            stop(CloseStatus.SESSION_NOT_RELIABLE);
            return;
        }
        pending.put(seq, message);
        notifyAll();
    }

    // A standings snapshot supersedes older snapshots. It never consumes a ball slot or cursor.
    synchronized void offerLeaderboard(long afterBall, TextMessage message) {
        if (closing != null || afterBall <= boardAfter) return;
        boardAfter = afterBall;
        latestBoard = message;
        notifyAll();
    }

    synchronized void offerChat(TextMessage message) {
        if (closing != null) return;
        if (chats.size() >= MAX_PENDING) {
            stop(CloseStatus.SESSION_NOT_RELIABLE);
            return;
        }
        chats.addLast(message);
        notifyAll();
    }

    synchronized void offerUpdate(long after, TextMessage frame) {
        if (closing != null) return;
        // Recoverable via REST. Never disconnect a ball subscriber for a late annotation.
        if (updates.size() == MAX_PENDING) updates.removeFirst();
        updates.addLast(new Update(after, frame));
        notifyAll();
    }

    synchronized void stop(CloseStatus status) {
        if (closing == null) closing = status;
        notifyAll();
    }

    void pong() {
        awaitingPong = false;
    }

    void run() {
        try {
            // Already registered. Anything committed during this read is also eligible for the mailbox.
            catchUp(replay.highWater(matchId).orElseThrow());
            while (closing == null) {
                heartbeat();
                long seq;
                TextMessage next;
                synchronized (this) {
                    // An empty mailbox is the replay/live boundary. Offer and wait share this lock.
                    if (closing != null) break;
                    if (!pending.isEmpty()) {
                        seq = pending.firstKey();
                        next = pending.get(seq);
                    } else if (latestBoard != null && cursor >= boardAfter) {
                        seq = 0; // Local discriminator, never sent on the wire.
                        next = latestBoard;
                        latestBoard = null;
                    } else if (!chats.isEmpty()) {
                        seq = 0;
                        next = chats.removeFirst();
                    } else if (!updates.isEmpty() && cursor >= updates.peek().after()) {
                        seq = 0;
                        next = updates.removeFirst().frame();
                    } else {
                        long remaining = nextPing - System.nanoTime();
                        if (remaining > 0) TimeUnit.NANOSECONDS.timedWait(this, remaining);
                        continue;
                    }
                }
                if (seq == 0) {
                    send(next);
                    continue;
                }
                if (seq > cursor + 1) catchUp(seq - 1);
                deliver(seq, next);
            }
        } catch (InterruptedException interrupted) {
            stop(CloseStatus.GOING_AWAY);
            Thread.currentThread().interrupt();
        } catch (IOException | RuntimeException failure) {
            stop(CloseStatus.SERVER_ERROR);
        } finally {
            try {
                if (socket.isOpen()) socket.close(closing == null ? CloseStatus.SERVER_ERROR : closing);
            } catch (IOException ignored) {
                // Transport is already unusable. The registry still unregisters this writer.
            }
        }
    }

    private void catchUp(long through) throws IOException {
        while (cursor < through && closing == null) {
            var page = replay.page(matchId, cursor, through);
            if (page.isEmpty()) throw new IOException("Missing committed sequence");
            for (var ball : page) {
                if (closing != null) return;
                heartbeat();
                deliver(ball.seq(), new TextMessage(json.writeValueAsString(ball)));
            }
        }
    }

    private void deliver(long seq, TextMessage message) throws IOException {
        if (closing != null) return;
        if (seq != cursor + 1) throw new IOException("Noncontiguous sequence");
        send(message);
        synchronized (this) {
            cursor = seq;
            pending.headMap(cursor, true).clear();
        }
    }

    private void heartbeat() throws IOException {
        long now = System.nanoTime();
        if (now - nextPing < 0) return;
        if (awaitingPong) throw new IOException("Pong timeout");
        awaitingPong = true;
        nextPing = now + PING_INTERVAL;
        send(new PingMessage());
    }

    private void send(WebSocketMessage<?> message) throws IOException {
        if (!socket.isOpen()) throw new IOException("Closed connection");
        long started = System.nanoTime();
        socket.sendMessage(message);
        if (System.nanoTime() - started > TimeUnit.MILLISECONDS.toNanos(SEND_TIMEOUT_MS)) {
            stop(CloseStatus.SESSION_NOT_RELIABLE);
        }
    }
}
