package com.krikbuzz.live.notification;

import com.krikbuzz.live.match.MatchRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import static org.springframework.http.HttpStatus.*;

@Service
class SubscriptionService {
    private final MatchRepository matches;
    private final PushSubscriptionRepository devices;
    private final WebPushSettings settings;

    SubscriptionService(MatchRepository matches, PushSubscriptionRepository devices, WebPushSettings settings) {
        this.matches = matches;
        this.devices = devices;
        this.settings = settings;
    }

    private void validate(String match, String endpoint) {
        if (!PushEndpoint.trusted(endpoint)) throw new ResponseStatusException(BAD_REQUEST);
        if (!matches.existsById(match)) throw new ResponseStatusException(NOT_FOUND);
    }

    @Transactional
    public void subscribe(String match, long user, NotificationController.Subscribe input) {
        if (!settings.enabled()) throw new ResponseStatusException(SERVICE_UNAVAILABLE);
        validate(match, input.endpoint());
        var keys = input.keys();
        try {
            WebPushSettings.checkPublic(keys.p256dh());
            WebPushSettings.decode(keys.auth(), 16);
        } catch (Exception invalid) { throw new ResponseStatusException(BAD_REQUEST); }
        long device = devices.register(user, input.endpoint(), keys.p256dh(), keys.auth())
                .orElseThrow(() -> new ResponseStatusException(CONFLICT));
        devices.optIn(device, match);
    }

    @Transactional
    public void unsubscribe(String match, long user, String endpoint) {
        validate(match, endpoint);
        devices.lockOwned(endpoint, user).ifPresent(device -> {
            if (devices.optOut(device, match) > 0) devices.prune(device);
        });
    }
}
