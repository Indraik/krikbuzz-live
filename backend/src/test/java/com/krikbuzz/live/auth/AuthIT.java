package com.krikbuzz.live.auth;

import com.krikbuzz.live.KrikbuzzLiveApplication;
import com.krikbuzz.live.TestKey;
import jakarta.validation.Validator;
import org.junit.jupiter.api.*;
import org.springframework.boot.SpringApplication;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.net.URI;
import java.net.http.*;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;

import static org.junit.jupiter.api.Assertions.*;

// Deliberately opt-in. This suite inserts test accounts in a new local test database.
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class AuthIT {
    private static final String ADMIN = "bootstrap@example.invalid";
    private final String adminPassword = TestKey.key();
    private final JsonMapper json = JsonMapper.builder().build();
    private final HttpClient client = HttpClient.newHttpClient();
    private ConfigurableApplicationContext app;
    private UserRepository users;
    private PasswordEncoder encoder;
    private String base;

    @BeforeAll
    void start() {
        String url = System.getenv("DB_URL");
        assertTrue(url != null && url.matches("jdbc:postgresql://(localhost|127[.]0[.]0[.]1):[0-9]+/krikbuzz_test_[a-f0-9]{32}"),
                "Use an isolated local krikbuzz_test_<32 hex digits> database");
        app = SpringApplication.run(KrikbuzzLiveApplication.class,
                "--simulator.enabled=false", "--server.address=127.0.0.1", "--server.port=0", "--logging.level.root=ERROR",
                "--spring.datasource.url=" + url, "--krikbuzz.jwt.secret=" + TestKey.key(),
                "--krikbuzz.admin.email=" + ADMIN, "--krikbuzz.admin.password=" + adminPassword,
                "--krikbuzz.admin.name=Bootstrap");
        users = app.getBean(UserRepository.class);
        encoder = app.getBean(PasswordEncoder.class);
        base = "http://127.0.0.1:" + app.getEnvironment().getRequiredProperty("local.server.port") + "/api/auth/";
    }

    @AfterAll
    void stop() {
        client.close();
        if (app != null) app.close();
    }

    private HttpRequest request(String action, Map<String, String> body) {
        return HttpRequest.newBuilder(URI.create(base + action)).header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body))).build();
    }

    private JsonNode send(HttpRequest request, int expected) throws Exception {
        var response = client.send(request, HttpResponse.BodyHandlers.ofString());
        assertEquals(expected, response.statusCode());
        assertFalse(response.body().contains("password"));
        assertFalse(response.body().contains("$2a$"));
        return json.readTree(response.body());
    }

    @Test
    void signupLoginAndMe() throws Exception {
        String password = TestKey.key();
        String email = "supporter@example.invalid";
        var signup = request("signup", Map.of("email", " Supporter@EXAMPLE.invalid ", "password", password,
                "name", "  Indra  ", "role", "ADMIN"));
        var created = send(signup, 201);
        var user = created.get("user");
        assertEquals(4, user.size());
        assertEquals("FAN", user.get("role").asString());
        assertEquals("Indra", user.get("name").asString());
        assertEquals(email, user.get("email").asString());
        var saved = users.findByEmailIgnoreCase(email).orElseThrow();
        assertTrue(saved.passwordHash().startsWith("$2"));
        assertTrue(encoder.matches(password, saved.passwordHash()));
        assertEquals(saved.getId().longValue(), user.get("id").asLong());

        send(signup, 409);
        send(request("signup", Map.of("name", "Other", "email", email, "password", password)), 409);
        var login = send(request("login", Map.of("email", email, "password", password)), 200);
        assertEquals(user, login.get("user"));
        assertFalse(created.get("token").equals(login.get("token")));
        for (var result : List.of(created, login)) {
            var me = HttpRequest.newBuilder(URI.create(base + "me"))
                    .header("Authorization", "Bearer " + result.get("token").asString()).build();
            assertEquals(user, send(me, 200));
        }
        send(HttpRequest.newBuilder(URI.create(base + "me")).build(), 401);
        var wrong = send(request("login", Map.of("email", email, "password", TestKey.key())), 401);
        assertEquals(wrong, send(request("login", Map.of("email", "missing@example.invalid", "password", password)), 401));
    }

    @Test
    void duplicateRaceCreatesOneAccount() {
        var signup = request("signup", Map.of("name", "Race", "email", "race@example.invalid", "password", TestKey.key()));
        var first = client.sendAsync(signup, HttpResponse.BodyHandlers.discarding());
        var second = client.sendAsync(signup, HttpResponse.BodyHandlers.discarding());
        CompletableFuture.allOf(first, second).join();
        assertEquals(List.of(201, 409), List.of(first.join().statusCode(), second.join().statusCode())
                .stream().sorted().toList());
    }

    @Test
    void adminIsIdempotentAndKeepsOriginalPassword() throws Exception {
        var original = users.findByEmailIgnoreCase(ADMIN).orElseThrow();
        assertEquals(Role.ADMIN, original.getRole());
        assertTrue(encoder.matches(adminPassword, original.passwordHash()));
        app.getBean(AdminBootstrap.class).run(null);
        bootstrap(ADMIN, TestKey.key());
        var unchanged = users.findByEmailIgnoreCase(ADMIN).orElseThrow();
        assertEquals(original.getId(), unchanged.getId());
        assertTrue(original.passwordHash().equals(unchanged.passwordHash()));
        var login = send(request("login", Map.of("email", ADMIN, "password", adminPassword)), 200);
        assertEquals("ADMIN", login.get("user").get("role").asString());
    }

    @Test
    void bootstrapDoesNotPromoteFanOrCreatePartialAccount() throws Exception {
        String email = "existing@example.invalid";
        String password = TestKey.key();
        send(request("signup", Map.of("name", "Test", "email", email, "password", password)), 201);
        bootstrap("Existing@example.invalid", TestKey.key());
        var existing = users.findByEmailIgnoreCase(email).orElseThrow();
        assertEquals(Role.FAN, existing.getRole());
        assertTrue(encoder.matches(password, existing.passwordHash()));
        bootstrap("partial@example.invalid", "");
        assertTrue(users.findByEmailIgnoreCase("partial@example.invalid").isEmpty());
    }

    private void bootstrap(String email, String password) {
        var candidate = new AdminBootstrap(users, encoder, app.getBean(Validator.class), email, password, "Test");
        new TransactionTemplate(app.getBean(PlatformTransactionManager.class))
                .executeWithoutResult(tx -> candidate.run(null));
    }
}
