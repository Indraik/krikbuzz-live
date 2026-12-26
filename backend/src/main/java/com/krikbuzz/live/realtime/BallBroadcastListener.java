package com.krikbuzz.live.realtime;

import com.krikbuzz.live.event.BallCommittedEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import tools.jackson.databind.ObjectMapper;

@Component
public class BallBroadcastListener {
    private final MatchConnectionRegistry registry;
    private final ObjectMapper json;

    public BallBroadcastListener(MatchConnectionRegistry registry, ObjectMapper json) {
        this.registry = registry;
        this.json = json;
    }

    // SimulationService already publishes this immutable payload from afterCommit.
    @EventListener
    public void broadcast(BallCommittedEvent ball) {
        var clients = registry.subscribers(ball.matchId());
        if (clients.isEmpty()) return;
        try {
            var message = new TextMessage(json.writeValueAsString(ball));
            clients.forEach(client -> client.offer(ball.seq(), message));
        } catch (RuntimeException failure) {
            clients.forEach(client -> client.stop(CloseStatus.SERVER_ERROR));
        }
    }
}
