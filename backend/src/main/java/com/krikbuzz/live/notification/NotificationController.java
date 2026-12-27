package com.krikbuzz.live.notification;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
class NotificationController {
    record Key(boolean enabled, String publicKey) {}
    record Keys(@NotBlank @Size(max=88) String p256dh, @NotBlank @Size(max=24) String auth) {}
    record Subscribe(@NotBlank @Size(max=2048) String endpoint, @Valid @NotNull Keys keys) {
        @com.fasterxml.jackson.annotation.JsonAnySetter
        public void extra(String field, Object value) {
            if (!"expirationTime".equals(field)) throw new IllegalArgumentException();
        }
    }
    record Unsubscribe(@NotBlank @Size(max=2048) String endpoint) {}
    record State(boolean subscribed) {}

    private final SubscriptionService subscriptions;
    private final WebPushSettings settings;

    NotificationController(SubscriptionService subscriptions, WebPushSettings settings) {
        this.subscriptions = subscriptions;
        this.settings = settings;
    }

    @GetMapping("/notifications/vapid-public-key")
    Key key() { return new Key(settings.enabled(), settings.publicKey); }

    @PostMapping("/matches/{id}/notifications/subscribe")
    State subscribe(@PathVariable String id, @AuthenticationPrincipal Jwt jwt, @Valid @RequestBody Subscribe input) {
        subscriptions.subscribe(id, Long.parseLong(jwt.getSubject()), input);
        return new State(true);
    }

    @PostMapping("/matches/{id}/notifications/unsubscribe")
    State unsubscribe(@PathVariable String id, @AuthenticationPrincipal Jwt jwt, @Valid @RequestBody Unsubscribe input) {
        subscriptions.unsubscribe(id, Long.parseLong(jwt.getSubject()), input.endpoint());
        return new State(false);
    }
}
