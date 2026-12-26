package com.krikbuzz.live.simulation;

import com.krikbuzz.live.KrikbuzzLiveApplication;
import com.krikbuzz.live.TestKey;
import com.krikbuzz.live.event.BallCommittedEvent;
import com.krikbuzz.live.scoring.ScorecardService;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.boot.SpringApplication;
import org.springframework.context.ConfigurableApplicationContext;

import static org.junit.jupiter.api.Assertions.*;

/** Explicit live timing experiment. Run alone on a new disposable PostgreSQL database. */
class LiveSimulatorIT {
    static ConfigurableApplicationContext start(boolean enabled, String... extra) {
        return startWith(new Class<?>[]{KrikbuzzLiveApplication.class}, enabled, extra);
    }

    static ConfigurableApplicationContext startWith(Class<?>[] sources, boolean enabled, String... extra) {
        String url = System.getenv("DB_URL");
        assertTrue(url != null && url.matches("jdbc:postgresql://(localhost|127[.]0[.]0[.]1):[0-9]+/krikbuzz_test_[a-f0-9]{32}"));
        var args = new java.util.ArrayList<>(List.of("--spring.datasource.url=" + url,
                "--GROQ_RPM=0", "--GEMINI_RPM=0", "--server.address=127.0.0.1", "--server.port=0", "--logging.level.root=ERROR",
                "--krikbuzz.jwt.secret=" + TestKey.key(),
                "--simulator.enabled=" + enabled, "--simulator.interval-ms=2500"));
        if (extra.length == 0) args.add("--krikbuzz.admin.email=");
        args.addAll(List.of(extra));
        return SpringApplication.run(sources, args.toArray(String[]::new));
    }

    @Test
    void observeTwentyThenRestart() throws Exception {
        long last;
        long session;
        try (var app = start(true)) {
            var scores = app.getBean(ScorecardService.class);
            var deadline = Instant.now().plusSeconds(80);
            while (scores.matches().getFirst().lastSeq() < 20 && Instant.now().isBefore(deadline)) {
                Thread.sleep(250);
            }
            var snapshot = scores.scorecard("demo");
            last = snapshot.lastSeq();
            session = snapshot.match().sessionId();
            var balls = scores.replay("demo", 0);
            assertTrue(last >= 20);
            var timings = new java.util.LongSummaryStatistics();
            int runs = 0, legal = 0, wickets = 0;
            for (int i = 0; i < last; i++) {
                var ball = balls.get(i);
                assertEquals(i + 1L, ball.seq());
                if (i > 0) timings.accept(Duration.between(balls.get(i - 1).timestamp(), ball.timestamp()).toMillis());
                runs += ball.runs() + ball.extras();
                legal += ball.legal() ? 1 : 0;
                wickets += ball.wicket() ? 1 : 0;
                assertEquals(runs, ball.totalRuns());
                assertEquals(legal, ball.legalBalls());
                assertEquals(wickets, ball.totalWickets());
            }
            assertEquals(runs, snapshot.match().runs());
            assertEquals(legal, snapshot.match().legalBalls());
            assertEquals(wickets, snapshot.match().wickets());
            assertEquals(balls.subList((int) last - 6, (int) last), snapshot.lastSix());
            System.out.printf("LIVE seq=1..%d score=%d/%d legal=%d interval ms min=%d avg=%.1f max=%d%n",
                    last, runs, wickets, legal, timings.getMin(), timings.getAverage(), timings.getMax());
            assertTrue(timings.getMax() < 3000);
        }
        try (var restarted = start(false)) {
            var scores = restarted.getBean(ScorecardService.class);
            var snapshot = scores.scorecard("demo");
            assertTrue(snapshot.lastSeq() >= last);
            assertEquals(session, snapshot.match().sessionId());
            BallCommittedEvent next = restarted.getBean(SimulationService.class).advance("demo", false);
            assertNotNull(next);
            assertEquals(snapshot.lastSeq() + 1, next.seq());
            assertEquals(session, next.sessionId());
            assertEquals(snapshot.striker(), next.striker());
            assertEquals(snapshot.bowler(), next.bowler());
            assertEquals(List.of(next), scores.replay("demo", snapshot.lastSeq()));
            System.out.printf("RESTART session=%d seq=%d%n", session, next.seq());
        }
    }
}
