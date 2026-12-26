package com.krikbuzz.live;

import java.security.SecureRandom;
import java.util.Base64;

public final class TestKey {
    private TestKey() {}

    public static String key() {
        byte[] bytes = new byte[32];
        new SecureRandom().nextBytes(bytes);
        return Base64.getEncoder().encodeToString(bytes);
    }
}
