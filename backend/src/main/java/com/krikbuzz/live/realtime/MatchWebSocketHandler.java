package com.krikbuzz.live.realtime;

import jakarta.websocket.Session;
import java.io.IOException;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.*;
import org.springframework.web.socket.adapter.NativeWebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;

@Component
public class MatchWebSocketHandler extends TextWebSocketHandler {
    private final MatchConnectionRegistry registry;

    public MatchWebSocketHandler(MatchConnectionRegistry registry) {
        this.registry = registry;
    }

    @Override
    public void afterConnectionEstablished(WebSocketSession socket) throws IOException {
        if (socket instanceof NativeWebSocketSession nativeSocket) {
            var session = nativeSocket.getNativeSession(Session.class);
            if (session != null) {
                session.getUserProperties().put("org.apache.tomcat.websocket.BLOCKING_SEND_TIMEOUT",
                        ClientConnection.SEND_TIMEOUT_MS);
                session.setMaxIdleTimeout(60000);
            }
        }
        var attributes = socket.getAttributes();
        registry.register(socket, (String) attributes.get("matchId"), (long) attributes.get("since"));
    }

    @Override
    protected void handlePongMessage(WebSocketSession socket, PongMessage pong) {
        registry.pong(socket);
    }

    @Override
    protected void handleTextMessage(WebSocketSession socket, TextMessage message) {
        registry.disconnect(socket, CloseStatus.POLICY_VIOLATION);
    }

    @Override
    public void handleTransportError(WebSocketSession socket, Throwable error) {
        registry.disconnect(socket, CloseStatus.SERVER_ERROR);
    }

    @Override
    public void afterConnectionClosed(WebSocketSession socket, CloseStatus status) {
        registry.disconnect(socket, status);
    }
}
