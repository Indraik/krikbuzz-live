package com.krikbuzz.live.realtime;

import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.http.server.ServletServerHttpRequest;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.server.HandshakeInterceptor;

@Component
public class MatchHandshakeInterceptor implements HandshakeInterceptor {
    private final ReplayService replay;

    public MatchHandshakeInterceptor(ReplayService replay) {
        this.replay = replay;
    }

    @Override
    public boolean beforeHandshake(ServerHttpRequest request, ServerHttpResponse response,
                                   WebSocketHandler handler, Map<String, Object> attributes) {
        var servlet = ((ServletServerHttpRequest) request).getServletRequest();
        var ids = servlet.getParameterValues("matchId");
        var cursors = servlet.getParameterValues("since");
        if (ids == null || ids.length != 1 || !ids[0].matches("[A-Za-z0-9_-]{1,64}")
                || (cursors != null && (cursors.length != 1 || !cursors[0].matches("[0-9]{1,19}")))) {
            return reject(response, HttpStatus.BAD_REQUEST);
        }
        long since;
        try {
            since = cursors == null ? 0 : Long.parseLong(cursors[0]);
        } catch (NumberFormatException overflow) {
            return reject(response, HttpStatus.BAD_REQUEST);
        }
        var latest = replay.highWater(ids[0]);
        if (latest.isEmpty()) return reject(response, HttpStatus.NOT_FOUND);
        if (since > latest.get()) return reject(response, HttpStatus.CONFLICT);
        attributes.put("matchId", ids[0]);
        attributes.put("since", since);
        return true;
    }

    private boolean reject(ServerHttpResponse response, HttpStatus status) {
        response.setStatusCode(status);
        return false;
    }

    @Override
    public void afterHandshake(ServerHttpRequest request, ServerHttpResponse response,
                               WebSocketHandler handler, Exception exception) {}
}
