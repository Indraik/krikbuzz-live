package com.krikbuzz.live.notification;

import java.net.*;
import java.util.Map;
import org.apache.hc.client5.http.DnsResolver;

// Validate the exact URL both on input and immediately before signing.
// Resolve inside the connection manager so there is no second lookup after validation.
final class PushEndpoint implements DnsResolver {
    private static final Map<String,String> PATHS = Map.of(
            "fcm.googleapis.com", "/(?:fcm/send|wp)/[A-Za-z0-9_:=~-]+",
            "updates.push.services.mozilla.com", "/wpush/v[12]/[A-Za-z0-9_=-]+",
            "web.push.apple.com", "/[A-Za-z0-9_=-]+");

    static boolean trusted(String endpoint) {
        if (endpoint == null || endpoint.length() > 2048) return false;
        try {
            URI uri = URI.create(endpoint);
            String host = uri.getHost();
            return host != null && PATHS.containsKey(host)
                    && endpoint.equals("https://" + host + uri.getRawPath())
                    && uri.getRawPath().matches(PATHS.get(host));
        } catch (IllegalArgumentException invalid) { return false; }
    }

    static boolean routable(InetAddress ip) {
        if (ip.isAnyLocalAddress() || ip.isLoopbackAddress() || ip.isLinkLocalAddress()
                || ip.isSiteLocalAddress() || ip.isMulticastAddress()) return false;
        byte[] raw = ip.getAddress();
        int a = raw[0] & 255, b = raw[1] & 255, c = raw[2] & 255;
        if (raw.length == 16) {
            // Global unicast only, excluding documentation, transition and special prefixes.
            return (a & 224) == 32 && !(a == 32 && (b == 2 || b == 1 && (c < 2 || c == 13)))
                    && !(a == 63 && (b & 240) == 240);
        }
        return a > 0 && a < 224 && !(a == 100 && b >= 64 && b <= 127)
                && !(a == 192 && (b == 0 || b == 88 && c == 99))
                && !(a == 198 && (b == 18 || b == 19 || b == 51 && c == 100))
                && !(a == 203 && b == 0 && c == 113);
    }

    @Override public InetAddress[] resolve(String host) throws UnknownHostException {
        if (!PATHS.containsKey(host)) throw new UnknownHostException();
        var addresses = InetAddress.getAllByName(host);
        for (var address : addresses) if (!routable(address)) throw new UnknownHostException();
        return addresses;
    }

    @Override public String resolveCanonicalHostname(String host) throws UnknownHostException {
        if (!PATHS.containsKey(host)) throw new UnknownHostException();
        return host;
    }
}
