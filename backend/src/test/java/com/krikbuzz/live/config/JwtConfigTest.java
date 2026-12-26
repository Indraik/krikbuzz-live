package com.krikbuzz.live.config;

import com.krikbuzz.live.TestKey;
import org.junit.jupiter.api.Test;
import java.util.Base64;
import static org.junit.jupiter.api.Assertions.*;

class JwtConfigTest {
    @Test
    void rejectsMissingMalformedAndShortSecrets() {
        var config = new JwtConfig();
        for (String secret : new String[]{"", "not base64!", Base64.getEncoder().encodeToString(new byte[31])}) {
            var error = assertThrows(IllegalStateException.class, () -> config.signingKey(secret));
            assertTrue(error.getMessage().contains("JWT_SECRET"));
        }
        assertDoesNotThrow(() -> config.signingKey(TestKey.key()));
    }
}
