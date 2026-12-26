package com.krikbuzz.live.realtime;

import jakarta.annotation.PreDestroy;
import java.io.IOException;
import java.util.*;
import java.util.concurrent.*;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.*;
import tools.jackson.databind.ObjectMapper;

@Component
public class MatchConnectionRegistry {
    private static final int MAX_CONNECTIONS = 128;
    private final ThreadPoolExecutor writers = new ThreadPoolExecutor(0, MAX_CONNECTIONS, 30, TimeUnit.SECONDS,
            new SynchronousQueue<>(), Thread.ofPlatform().daemon().name("match-writer-", 0).factory());
    private final Map<String, Map<String, ClientConnection>> groups = new HashMap<>();
    private final ReplayService replay;
    private final ObjectMapper json;

    public MatchConnectionRegistry(ReplayService replay, ObjectMapper json) {
        this.replay = replay;
        this.json = json;
    }

    void register(WebSocketSession socket, String matchId, long since) throws IOException {
        var client = new ClientConnection(socket, matchId, since, replay, json);
        synchronized (this) {
            groups.computeIfAbsent(matchId, ignored -> new HashMap<>()).put(socket.getId(), client);
            try {
                writers.execute(() -> {
                    try {
                        client.run();
                    } finally {
                        remove(matchId, socket.getId());
                    }
                });
                return;
            } catch (RejectedExecutionException full) {
                remove(matchId, socket.getId());
            }
        }
        socket.close(CloseStatus.SERVICE_OVERLOAD);
    }

    private synchronized ClientConnection remove(String id, String socketId) {
        var group = groups.get(id);
        if (group == null) return null;
        var client = group.remove(socketId);
        if (group.isEmpty()) groups.remove(id);
        return client;
    }

    void disconnect(WebSocketSession socket, CloseStatus status) {
        var client = remove((String) socket.getAttributes().get("matchId"), socket.getId());
        if (client != null) client.stop(status);
    }

    synchronized void pong(WebSocketSession socket) {
        var group = groups.get(socket.getAttributes().get("matchId"));
        if (group == null) return;
        var client = group.get(socket.getId());
        if (client != null) client.pong();
    }

    synchronized List<ClientConnection> subscribers(String id) {
        var group = groups.get(id);
        return group == null ? List.of() : List.copyOf(group.values());
    }

    public synchronized int activeCount() {
        return groups.values().stream().mapToInt(Map::size).sum();
    }

    @PreDestroy
    public void shutdown() {
        synchronized (this) {
            writers.shutdown();
            groups.values().forEach(group -> group.values().forEach(c -> c.stop(CloseStatus.GOING_AWAY)));
            groups.clear();
        }
        try {
            if (!writers.awaitTermination(5, TimeUnit.SECONDS)) writers.shutdownNow();
        } catch (InterruptedException interrupted) {
            writers.shutdownNow();
            Thread.currentThread().interrupt();
        }
    }
}
