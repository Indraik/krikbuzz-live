package com.krikbuzz.live.notification;

import java.net.InetAddress;
import java.util.List;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class WebPushTest {
    @Test void rejectsUntrustedOriginsAndSpecialAddresses() throws Exception {
        for (var url : List.of("http://fcm.googleapis.com/fcm/send/a", "https://localhost/test",
                "https://fcm.googleapis.com.attacker.invalid/fcm/send/a", "https://127.0.0.1/",
                "https://fcm.googleapis.com@localhost/fcm/send/a", "https://fcm.googleapis.com:443/fcm/send/a",
                "https://web.push.apple.com/../foo", "https://fcm.googleapis.com/fcm/send/a?redirect=b",
                "https://web.push.apple.com/abc#x", "https://web.push.apple.com/%2e%2e",
                "https://updates.push.services.mozilla.com/wpush/v2/a/extra", "https://[::1]/x"))
            assertFalse(PushEndpoint.trusted(url));
        assertTrue(PushEndpoint.trusted("https://fcm.googleapis.com/fcm/send/token:abc-_"));
        assertTrue(PushEndpoint.trusted("https://updates.push.services.mozilla.com/wpush/v2/abc="));
        assertTrue(PushEndpoint.trusted("https://web.push.apple.com/token"));
        for (var ip : List.of("10.0.0.1", "127.0.0.1", "169.254.169.254", "192.168.1.1",
                "172.16.0.1", "100.64.0.1", "0.0.0.0", "::1", "fc00::1", "fe80::1", "::ffff:10.0.0.1"))
            assertFalse(PushEndpoint.routable(InetAddress.getByName(ip)));
        assertTrue(PushEndpoint.routable(InetAddress.getByName("8.8.8.8")));
    }

    @Test void enabledRequiresMatchingKeysAndContact() throws Exception {
        var a = new PushTestKeys();
        var b = new PushTestKeys();
        assertFalse(new WebPushSettings(false, "", "", "").enabled());
        assertThrows(IllegalStateException.class, () -> new WebPushSettings(true, a.pub, a.priv, ""));
        assertThrows(IllegalStateException.class, () -> new WebPushSettings(true, "", "", "mailto:test@example.org"));
        assertThrows(IllegalStateException.class, () -> new WebPushSettings(true, a.pub, b.priv, "https://example.org"));
        assertTrue(new WebPushSettings(true, a.pub, a.priv, "mailto:test@example.org").enabled());
    }

    @Test void signsAndEncryptsWithoutNetwork() throws Exception {
        var a = new PushTestKeys();
        var b = new PushTestKeys();
        var settings = new WebPushSettings(true, a.pub, a.priv, "mailto:test@example.org");
        var s = new PushSubscription();
        s.setEndpoint("https://fcm.googleapis.com/fcm/send/synthetic");
        s.setP256dh(b.pub);
        s.setAuth(b.auth);
        var prepared = settings.signer.prepare(s, "wicket".getBytes(), 55);
        assertTrue(prepared.getBody().length > 80);
        assertTrue(prepared.getHeaders().entrySet().stream().anyMatch(e ->
                e.getKey().equalsIgnoreCase("authorization") && e.getValue().startsWith("vapid t=")));
        assertTrue(prepared.getHeaders().containsValue("aes128gcm"));
        assertTrue(prepared.getHeaders().containsValue("55"));
    }
}
