package com.krikbuzz.live.notification;

import java.net.URI;
import java.security.Security;
import java.util.Base64;
import nl.martijndwars.webpush.*;
import org.bouncycastle.jce.provider.BouncyCastleProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
final class WebPushSettings {
    final String publicKey;
    final Signer signer;

    WebPushSettings(@Value("${WEB_PUSH_ENABLED:false}") boolean enabled,
                    @Value("${VAPID_PUBLIC_KEY:}") String publicKey,
                    @Value("${VAPID_PRIVATE_KEY:}") String privateKey,
                    @Value("${VAPID_SUBJECT:}") String subject) {
        if (!enabled) {
            this.publicKey = null;
            signer = null;
            return;
        }
        if (!validSubject(subject))
            throw new IllegalStateException("Set VAPID_SUBJECT to a mailto: contact or HTTPS URL");
        try {
            if (Security.getProvider("BC") == null) Security.addProvider(new BouncyCastleProvider());
            checkPublic(publicKey);
            decode(privateKey, 32);
            signer = new Signer(publicKey, privateKey, subject);
            if (!Utils.verifyKeyPair(signer.getPrivateKey(), signer.getPublicKey()))
                throw new IllegalArgumentException();
            this.publicKey = publicKey;
        } catch (Exception invalid) {
            throw new IllegalStateException("Set matching VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY (base64url P-256)");
        }
    }

    boolean enabled() { return signer != null; }

    private static boolean validSubject(String value) {
        try {
            URI uri = URI.create(value);
            return value.matches("mailto:[^@\\s?#]+@[^@\\s?#]+[.][^@\\s?#]+")
                    || ("https".equals(uri.getScheme()) && uri.getHost() != null && uri.getUserInfo() == null);
        } catch (IllegalArgumentException invalid) { return false; }
    }

    static byte[] decode(String value, int size) {
        var raw = Base64.getUrlDecoder().decode(value);
        if (raw.length != size || !Base64.getUrlEncoder().withoutPadding().encodeToString(raw).equals(value))
            throw new IllegalArgumentException();
        return raw;
    }

    static void checkPublic(String value) throws Exception {
        var raw = decode(value, 65);
        if (raw[0] != 4) throw new IllegalArgumentException();
        Utils.loadPublicKey(raw);
    }

    static final class Signer extends AbstractPushService<Signer> {
        Signer(String pub, String priv, String subject) throws Exception { super(pub, priv, subject); }

        HttpRequest prepare(PushSubscription device, byte[] message, int ttl) throws Exception {
            return prepareRequest(new Notification(device.endpoint(), device.publicKey(), device.auth(),
                    message, ttl), Encoding.AES128GCM);
        }
    }
}
