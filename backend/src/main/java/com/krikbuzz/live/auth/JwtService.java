package com.krikbuzz.live.auth;

import com.krikbuzz.live.config.JwtConfig;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.UUID;

@Service
public class JwtService {
    private final JwtEncoder encoder;
    private final long lifetime;

    public JwtService(JwtEncoder encoder, @Value("${krikbuzz.jwt.expiration-seconds:86400}") long lifetime) {
        if (lifetime <= 0 || lifetime > Integer.MAX_VALUE) {
            throw new IllegalArgumentException("JWT_EXPIRATION_SECONDS must be a positive 32-bit integer");
        }
        this.encoder = encoder;
        this.lifetime = lifetime;
    }

    public String issue(User user) {
        Instant now = Instant.now();
        var claims = JwtClaimsSet.builder()
                .issuer(JwtConfig.ISSUER)
                .subject(user.getId().toString())
                .issuedAt(now)
                .expiresAt(now.plusSeconds(lifetime))
                .id(UUID.randomUUID().toString())
                .claim("role", user.getRole().name())
                .build();
        var header = JwsHeader.with(MacAlgorithm.HS256).build();
        return encoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
    }
}
