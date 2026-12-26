package com.krikbuzz.live.realtime;

import com.krikbuzz.live.event.LeaderboardChanged;
import com.krikbuzz.live.prediction.PredictionDtos.Entry;
import java.util.List;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import tools.jackson.databind.ObjectMapper;

@Component
public class LeaderboardBroadcastListener {
    private final MatchConnectionRegistry registry;
    private final ObjectMapper json;

    public LeaderboardBroadcastListener(MatchConnectionRegistry registry, ObjectMapper json) {
        this.registry = registry;
        this.json = json;
    }

    private record Message(String type, String matchId, long sessionId, List<Entry> leaderboard) {}

    @EventListener
    public void broadcast(LeaderboardChanged event) {
        var board = event.snapshot();
        var clients = registry.subscribers(board.matchId());
        if (clients.isEmpty()) return;
        try {
            var payload = new Message("leaderboard", board.matchId(), board.sessionId(), board.leaderboard());
            var message = new TextMessage(json.writeValueAsString(payload));
            clients.forEach(client -> client.offerLeaderboard(event.afterBall(), message));
        } catch (RuntimeException failure) {
            clients.forEach(client -> client.stop(CloseStatus.SERVER_ERROR));
        }
    }
}
