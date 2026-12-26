package com.krikbuzz.live.realtime;

import java.util.Arrays;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;

@Configuration(proxyBeanMethods = false)
@EnableWebSocket
public class WebSocketConfig implements WebSocketConfigurer {
    private final MatchWebSocketHandler handler;
    private final MatchHandshakeInterceptor handshake;
    private final String[] origins;

    public WebSocketConfig(MatchWebSocketHandler handler, MatchHandshakeInterceptor handshake,
                           @Value("${krikbuzz.cors-origins}") String allowed) {
        this.handler = handler;
        this.handshake = handshake;
        origins = Arrays.stream(allowed.split(",")).map(String::strip).filter(s -> !s.isEmpty()).toArray(String[]::new);
    }

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        registry.addHandler(handler, "/ws").addInterceptors(handshake).setAllowedOrigins(origins);
    }
}
