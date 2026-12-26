package com.krikbuzz.live.realtime;

import com.krikbuzz.live.commentary.CoverageWorker.Update;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.TextMessage;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;

@Component
public class CoverageBroadcastListener {
    private final MatchConnectionRegistry registry;
    private final ObjectMapper json;

    public CoverageBroadcastListener(MatchConnectionRegistry registry, ObjectMapper json) {
        this.registry = registry;
        this.json = json;
    }

    @EventListener
    public void broadcast(Update event) {
        var subscribers = registry.subscribers(event.matchId());
        if (subscribers.isEmpty()) return;
        ObjectNode node = json.valueToTree(event.payload());
        node.put("type", event.type());
        node.put("matchId", event.matchId());
        var frame = new TextMessage(json.writeValueAsString(node));
        subscribers.forEach(client -> client.offerUpdate(event.after(), frame));
    }
}
