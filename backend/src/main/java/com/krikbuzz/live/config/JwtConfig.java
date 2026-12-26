package com.krikbuzz.live.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;

import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import java.time.Duration;
import java.util.Base64;

@Configuration
public class JwtConfig {
    public static final String ISSUER = "https://krikbuzz.live";

    @Bean
    SecretKey signingKey(@Value("${krikbuzz.jwt.secret:}") String secret) {
        byte[] bytes;
        try {
            bytes = Base64.getDecoder().decode(secret);
        } catch (IllegalArgumentException invalid) {
            throw new IllegalStateException("JWT_SECRET must be Base64 encoded");
        }
        if (bytes.length < 32) {
            throw new IllegalStateException("JWT_SECRET is required and must decode to at least 32 random bytes");
        }
        return new SecretKeySpec(bytes, "HmacSHA256");
    }

    @Bean
    JwtEncoder jwtEncoder(SecretKey key) {
        return NimbusJwtEncoder.withSecretKey(key).algorithm(MacAlgorithm.HS256).build();
    }

    @Bean
    JwtDecoder jwtDecoder(SecretKey key) {
        var decoder = NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
        var timestamps = new JwtTimestampValidator(Duration.ZERO);
        timestamps.setAllowEmptyExpiryClaim(false);
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
                timestamps, new JwtIssuerValidator(ISSUER),
                new JwtClaimValidator<String>("sub", JwtConfig::validId),
                new JwtClaimValidator<String>("role", role -> "FAN".equals(role) || "ADMIN".equals(role))));
        return decoder;
    }

    private static boolean validId(String subject) {
        try {
            return Long.parseLong(subject) > 0;
        } catch (NumberFormatException invalid) {
            return false;
        }
    }
}
