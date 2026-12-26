package com.krikbuzz.live.chat;

import com.krikbuzz.live.auth.UserRepository;
import com.krikbuzz.live.match.MatchRepository;
import com.krikbuzz.live.chat.ChatDtos.*;
import java.util.regex.Pattern;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ChatService {
    private static final Pattern VISIBLE = Pattern.compile("[\\p{L}\\p{N}\\p{P}\\p{S}]");
    private final ChatMessageRepository messages;
    private final MatchRepository matches;
    private final UserRepository users;
    private final ChatModerationService moderation;
    private final TransactionTemplate transaction;
    private final ApplicationEventPublisher events;

    public ChatService(ChatMessageRepository messages, MatchRepository matches, UserRepository users,
                       ChatModerationService moderation, TransactionTemplate transaction,
                       ApplicationEventPublisher events) {
        this.messages = messages;
        this.matches = matches;
        this.users = users;
        this.moderation = moderation;
        this.transaction = transaction;
        this.events = events;
    }

    public Message submit(String id, long userId, String text) {
        if (text == null || text.codePointCount(0, text.length()) > 500
                || text.codePoints().anyMatch(ChatService::unsafe)
                || !VISIBLE.matcher(text).find()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        requireMatch(id);
        switch (moderation.check(text)) {
            case BLOCK -> throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_CONTENT);
            case UNAVAILABLE -> throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
            case ALLOW -> { }
        }
        return transaction.execute(status -> {
            var row = new ChatMessage();
            row.setMatch(matches.getReferenceById(id));
            row.setUser(users.findById(userId).orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED)));
            row.setText(text);
            var message = Message.from(messages.saveAndFlush(row));
            events.publishEvent(message);
            return message;
        });
    }

    private static boolean unsafe(int c) {
        return Character.isISOControl(c) || Character.getType(c) == Character.SURROGATE
                || c == 0x2028 || c == 0x2029
                || (Character.getType(c) == Character.FORMAT && c != 0x200c && c != 0x200d);
    }

    public History history(String id, int limit, Long before) {
        if (limit < 1 || limit > 100 || (before != null && before <= 0)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        requireMatch(id);
        var page = PageRequest.of(0, limit);
        var rows = before == null ? messages.findByMatchIdOrderByCreatedAtDescIdDesc(id, page)
                : messages.before(id, messages.findByMatchIdAndId(id, before)
                        .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST)).getCreatedAt(),
                        before, page);
        return new History(id, rows.reversed().stream().map(Message::from).toList());
    }

    private void requireMatch(String id) {
        if (!matches.existsById(id)) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    }
}
