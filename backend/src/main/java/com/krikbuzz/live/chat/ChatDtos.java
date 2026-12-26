package com.krikbuzz.live.chat;

import java.time.Instant;
import java.util.List;

public final class ChatDtos {
    private ChatDtos() {}

    public record Message(long id, String matchId, long userId, String name, String text, Instant createdAt) {
        static Message from(ChatMessage row) {
            return new Message(row.getId(), row.getMatch().getId(), row.getUser().getId(),
                    row.getUser().getName(), row.getText(), row.getCreatedAt());
        }
    }

    public record History(String matchId, List<Message> messages) {}
}
