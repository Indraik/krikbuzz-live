package com.krikbuzz.live;

import com.krikbuzz.live.match.MatchFormat;
import com.krikbuzz.live.match.MatchRepository;
import com.krikbuzz.live.match.MatchSessionRepository;
import com.krikbuzz.live.scoring.BallRepository;
import com.krikbuzz.live.team.PlayerRepository;
import com.krikbuzz.live.team.TeamRepository;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.boot.SpringApplication;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;

import static org.junit.jupiter.api.Assertions.*;

// Explicitly run with -Dtest=DatabaseIT on a fresh database. Flyway runs at startup.
class DatabaseIT {
    @Test
    void startsWithValidatedSeedAndPublicHealth() throws Exception {
        try (var app = SpringApplication.run(KrikbuzzLiveApplication.class,
                "--krikbuzz.jwt.secret=" + TestKey.key(), "--krikbuzz.admin.email=",
                "--WEB_PUSH_ENABLED=false", "--simulator.enabled=false", "--server.address=127.0.0.1", "--server.port=0", "--logging.level.root=ERROR")) {
            var flyway = app.getBean(Flyway.class);
            flyway.validate();
            assertEquals(7, flyway.info().applied().length);
            var daily = app.getBean(com.krikbuzz.live.ai.DailyBudget.class);
            var background = com.krikbuzz.live.ai.AiProviderRouter.Feature.BACKGROUND;
            var ask = com.krikbuzz.live.ai.AiProviderRouter.Feature.ASK;
            var chat = com.krikbuzz.live.ai.AiProviderRouter.Feature.CHAT;
            assertFalse(daily.acquire("test", 0, chat));
            assertFalse(daily.acquire("test", 4, background));
            assertTrue(daily.acquire("test", 4, com.krikbuzz.live.ai.AiProviderRouter.Feature.SUMMARY));
            assertTrue(daily.acquire("test", 4, ask));
            assertFalse(daily.acquire("test", 4, ask));
            assertTrue(daily.acquire("test", 4, chat));
            assertTrue(daily.acquire("test", 4, chat));
            assertFalse(daily.acquire("test", 4, chat));
            assertTrue(daily.acquire("other", 8, background));
            assertFalse(daily.acquire("other", 8, background));
            assertTrue(daily.acquire("other", 8, com.krikbuzz.live.ai.AiProviderRouter.Feature.SUMMARY));
            assertFalse(daily.acquire("other", 8, com.krikbuzz.live.ai.AiProviderRouter.Feature.SUMMARY));
            assertEquals(2, app.getBean(TeamRepository.class).count());
            assertEquals(22, app.getBean(PlayerRepository.class).count());
            var matches = app.getBean(MatchRepository.class);
            assertEquals(1, matches.count());
            var demo = matches.findDemo().orElseThrow();
            assertEquals("demo", demo.getId());
            assertEquals(MatchFormat.T20, demo.getMatchFormat());
            assertEquals(20, demo.getOversPerInnings());
            assertTrue(demo.isSimulatorEnabled());
            assertEquals(0, demo.getLastSeq());
            assertEquals(0, app.getBean(MatchSessionRepository.class).count());
            assertEquals(0, app.getBean(BallRepository.class).count());

            new TransactionTemplate(app.getBean(PlatformTransactionManager.class))
                .executeWithoutResult(tx -> {
                    assertTrue(matches.findByIdForUpdate("demo").isPresent());
                    tx.setRollbackOnly();
                });

            String port = app.getEnvironment().getRequiredProperty("local.server.port");
            var request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/api/health")).build();
            try (var client = HttpClient.newHttpClient()) {
                var response = client.send(request, HttpResponse.BodyHandlers.ofString());
                assertEquals(200, response.statusCode());
                assertEquals("{\"status\":\"ok\"}", response.body());
                var key = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port
                        + "/api/notifications/vapid-public-key")).build();
                var disabled = client.send(key, HttpResponse.BodyHandlers.ofString());
                assertEquals(200, disabled.statusCode());
                assertEquals("{\"enabled\":false,\"publicKey\":null}", disabled.body());
            }
        }
    }
}
