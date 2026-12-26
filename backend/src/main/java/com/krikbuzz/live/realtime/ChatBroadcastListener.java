package com.krikbuzz.live.realtime;

import com.krikbuzz.live.chat.ChatDtos.Message;
import java.time.Instant;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import tools.jackson.databind.ObjectMapper;

@Component
public class ChatBroadcastListener {
    private final MatchConnectionRegistry registry;
    private final ObjectMapper json;

    public ChatBroadcastListener(MatchConnectionRegistry registry, ObjectMapper json) {
        this.registry = registry;
        this.json = json;
    }

    private record Body(long id, long userId, String name, String text, Instant createdAt) {}
    private record Frame(String type, String matchId, Body message) {}

    @TransactionalEventListener
    public void afterCommit(Message event) {
        var clients = registry.subscribers(event.matchId());
        if (clients.isEmpty()) return;
        try {
            var body = new Body(event.id(), event.userId(), event.name(), event.text(), event.createdAt());
            var frame = new TextMessage(json.writeValueAsString(new Frame("chat", event.matchId(), body)));
            clients.forEach(client -> client.offerChat(frame));
        } catch (RuntimeException failure) {
            clients.forEach(client -> client.stop(CloseStatus.SERVER_ERROR));
        }
    }
}
