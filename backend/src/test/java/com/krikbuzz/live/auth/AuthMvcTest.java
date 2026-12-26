package com.krikbuzz.live.auth;

import com.krikbuzz.live.TestKey;
import com.krikbuzz.live.common.exception.GlobalExceptionHandler;
import com.krikbuzz.live.config.JwtConfig;
import com.krikbuzz.live.config.SecurityConfig;
import org.junit.jupiter.api.*;
import org.springframework.context.annotation.Profile;
import org.springframework.mock.web.MockServletContext;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.test.context.support.TestPropertySourceUtils;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.context.support.AnnotationConfigWebApplicationContext;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class AuthMvcTest {
    @EnableWebMvc
    static class WebConfig {}

    @RestController
    @Profile("mvc-test")
    static class Probe {
        @PostMapping("/api/matches/{id}/simulate")
        void simulate() {}

        @GetMapping("/api/failure")
        void fail() {
            throw new IllegalStateException("internal diagnostic");
        }
    }

    private final AnnotationConfigWebApplicationContext context = new AnnotationConfigWebApplicationContext();
    private final UserRepository users = mock(UserRepository.class);
    private final JsonMapper json = JsonMapper.builder().build();
    private final String password = " " + TestKey.key() + " ";
    private MockMvc mvc;
    private JwtEncoder encoder;
    private String fan;

    @BeforeAll
    void start() {
        context.setServletContext(new MockServletContext());
        context.getEnvironment().setActiveProfiles("mvc-test");
        TestPropertySourceUtils.addInlinedPropertiesToEnvironment(context, "krikbuzz.jwt.secret=" + TestKey.key());
        context.addBeanFactoryPostProcessor(factory -> factory.registerSingleton("users", users));
        context.register(WebConfig.class, SecurityConfig.class, AuthController.class, AuthService.class,
                JwtService.class, GlobalExceptionHandler.class, Probe.class);
        context.refresh();
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        encoder = context.getBean(JwtEncoder.class);
        var user = new User();
        ReflectionTestUtils.setField(user, "id", 42L);
        user.setName("Test");
        user.setRole(Role.FAN);
        user.setEmail("test@example.org");
        user.setPasswordHash(context.getBean(PasswordEncoder.class).encode(password));
        when(users.findById(42L)).thenReturn(Optional.of(user));
        when(users.findByEmailIgnoreCase(user.getEmail())).thenReturn(Optional.of(user));
        fan = context.getBean(JwtService.class).issue(user);
    }

    @AfterAll
    void close() {
        context.close();
    }

    private String signed(String role, String issuer, long seconds) {
        var now = Instant.now();
        var claims = JwtClaimsSet.builder().issuer(issuer).subject("42").issuedAt(now.minusSeconds(120))
                .expiresAt(now.plusSeconds(seconds)).claim("role", role).build();
        return encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
                .getTokenValue();
    }

    @Test
    void tokenUsesStableSubjectAndOneDayLifetime() {
        Jwt jwt = context.getBean(JwtDecoder.class).decode(fan);
        assertEquals("42", jwt.getSubject());
        assertEquals("FAN", jwt.getClaimAsString("role"));
        assertEquals(JwtConfig.ISSUER, jwt.getIssuer().toString());
        assertEquals("HS256", jwt.getHeaders().get("alg"));
        assertEquals(jwt.getIssuedAt().plusSeconds(86400), jwt.getExpiresAt());
        assertFalse(jwt.getClaims().containsKey("password"));
        assertFalse(jwt.getClaims().containsKey("passwordHash"));
    }

    @Test
    void currentUserRequiresValidBearer() throws Exception {
        mvc.perform(get("/api/auth/me")).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401));
        mvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + fan))
                .andExpect(status().isOk()).andExpect(jsonPath("$.id").value(42))
                .andExpect(jsonPath("$.passwordHash").doesNotExist());
    }

    @Test
    void invalidTokensAreRejected() throws Exception {
        int pos = fan.lastIndexOf('.') + 1;
        String modified = fan.substring(0, pos) + (fan.charAt(pos) == 'A' ? 'B' : 'A') + fan.substring(pos + 1);
        for (String token : new String[]{modified, "broken", signed("FAN", JwtConfig.ISSUER, -1),
                signed("ADMIN", "https://invalid.example", 60), signed("OTHER", JwtConfig.ISSUER, 60)}) {
            mvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + token))
                    .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.status").value(401));
        }
    }

    @Test
    void simulateIsAdminOnly() throws Exception {
        String path = "/api/matches/demo/simulate";
        mvc.perform(post(path)).andExpect(status().isUnauthorized());
        mvc.perform(post(path).header("Authorization", "Bearer " + fan))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.status").value(403));
        mvc.perform(post(path).header("Authorization", "Bearer " + signed("ADMIN", JwtConfig.ISSUER, 60)))
                .andExpect(status().isOk());
    }

    @Test
    void validationRejectsBadInputBeforePersistence() throws Exception {
        for (String body : new String[]{"{}", "{", signup("bad", password), signup("test@example.org", "short"),
                signup("test@example.org", "a".repeat(73)), signup("test@example.org", "é".repeat(37))}) {
            mvc.perform(post("/api/auth/signup").contentType("application/json").content(body))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.status").value(400));
        }
        verify(users, never()).insertIfAbsent(anyString(), anyString(), anyString(), anyString());
    }

    private String signup(String email, String secret) {
        return json.writeValueAsString(Map.of("email", email, "name", "Test", "password", secret));
    }

    @Test
    void loginPreservesWhitespaceAndHidesAccountExistence() throws Exception {
        mvc.perform(post("/api/auth/login").contentType("application/json")
                .content(json.writeValueAsString(Map.of("email", " TEST@Example.org ", "password", password))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.token").isString());
        for (String email : new String[]{"test@example.org", "unknown@example.org"}) {
            mvc.perform(post("/api/auth/login").contentType("application/json")
                    .content(json.writeValueAsString(Map.of("email", email, "password", password.strip()))))
                    .andExpect(status().isUnauthorized())
                    .andExpect(content().json("{\"status\":401,\"message\":\"Invalid credentials\"}"));
        }
    }

    @Test
    void preflightAllowsOnlyConfiguredOrigins() throws Exception {
        for (String origin : new String[]{"http://localhost:5173", "https://other.example"}) {
            var result = mvc.perform(options("/api/auth/me").header("Origin", origin)
                    .header("Access-Control-Request-Method", "GET")
                    .header("Access-Control-Request-Headers", "authorization"));
            if (origin.startsWith("http://localhost")) {
                result.andExpect(status().isOk()).andExpect(header().string("Access-Control-Allow-Origin", origin));
            } else {
                result.andExpect(status().isForbidden()).andExpect(jsonPath("$.status").value(403))
                        .andExpect(header().doesNotExist("Access-Control-Allow-Origin"));
            }
        }
    }

    @Test
    void publicRoutesReachMvcAndErrorsAreSanitized() throws Exception {
        mvc.perform(get("/api/matches")).andExpect(status().isNotFound()).andExpect(jsonPath("$.status").value(404));
        mvc.perform(post("/api/matches")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/failure").header("Authorization", "Bearer " + fan))
                .andExpect(status().isInternalServerError())
                .andExpect(content().json("{\"status\":500,\"message\":\"Internal Server Error\"}"));
    }
}
