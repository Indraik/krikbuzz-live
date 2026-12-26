package com.krikbuzz.live.commentary;

import com.krikbuzz.live.ai.*;
import com.krikbuzz.live.commentary.CommentaryGenerator.Delivery;
import com.krikbuzz.live.event.BallCommittedEvent;
import com.krikbuzz.live.event.BallCommittedEvent.Participant;
import com.krikbuzz.live.scoring.*;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import static com.krikbuzz.live.ai.StructuredOutput.JSON;
import static com.krikbuzz.live.scoring.ExtraType.*;
import static org.junit.jupiter.api.Assertions.*;

class CommentaryGeneratorTest {
    private Delivery ball(long id, int runs, ExtraType extra, boolean wicket, boolean free) {
        return new Delivery(id, new BallCommittedEvent("ball", "demo", 91, id + 100, 1, 1, 1,
                new Participant(id, "Batter" + id), new Participant(3, "Partner"), new Participant(4, "Bowler"),
                runs, extra == NONE ? 0 : 1, extra, wicket, wicket ? WicketType.BOWLED : null, extra == NONE,
                0, 0, 0, "0.0", 0, Instant.EPOCH), free);
    }

    @Test void allOutcomesAndFreeHit() {
        var events = List.of(ball(1,0,NONE,false,false), ball(2,1,NONE,false,false),
                ball(3,2,NONE,false,false), ball(4,3,NONE,false,false), ball(5,4,NONE,false,false),
                ball(6,6,NONE,false,false), ball(7,0,NONE,true,false), ball(8,0,WIDE,false,false),
                ball(9,4,NO_BALL,false,false), ball(10,6,NONE,false,true));
        var expected = List.of("no run", "single", "two", "three", "FOUR!", "SIX!", "WICKET!",
                "Wide!", "1 extra and 4 off the bat", "Free hit. SIX!");
        try (var router = new AiProviderRouter(List.of(), 1000)) {
            var result = new CommentaryGenerator(router).render(events, true);
            for (long id = 1; id <= events.size(); id++) {
                var line = result.get(id);
                assertEquals(ContentSource.FALLBACK, line.source());
                assertEquals(id + 100, line.ballSeq());
                assertEquals(91, line.sessionId());
                assertTrue(line.text().contains(expected.get((int)id - 1)));
                assertTrue(line.text().contains("Batter" + id));
            }
        }
    }

    @Test void validatedBatchAndCacheRebindPlayers() {
        var calls = new AtomicInteger();
        AiClient fake = (policy, data) -> {
            calls.incrementAndGet();
            var out = JSON.createObjectNode();
            JSON.readTree(data).properties().forEach(e -> out.put(e.getKey(), e.getValue().get(1).asString()));
            return out.toString();
        };
        try (var router = new AiProviderRouter(List.of(fake), 3000)) {
            var generator = new CommentaryGenerator(router);
            var batch = generator.render(List.of(ball(1,4,NONE,false,false), ball(2,6,NONE,false,false)), true);
            assertEquals(ContentSource.GENERATED, batch.get(1L).source());
            assertTrue(batch.get(2L).text().contains("SIX! Batter2"));
            var replay = generator.render(List.of(ball(3,4,NONE,false,false)), false).get(3L);
            assertEquals(ContentSource.CACHED_AI, replay.source());
            assertTrue(replay.text().contains("Batter3"));
            assertFalse(replay.text().contains("Batter1"));
            var live = generator.render(List.of(ball(4,4,NONE,false,false), ball(5,6,NONE,false,false)), true);
            assertEquals(ContentSource.CACHED_AI, live.get(4L).source());
            assertEquals(ContentSource.CACHED_AI, live.get(5L).source());
            assertEquals(1, calls.get());
            var mixed = generator.render(List.of(ball(6,4,NONE,false,false), ball(7,4,NONE,false,true),
                    ball(8,4,NONE,false,true)), true);
            assertEquals(ContentSource.CACHED_AI, mixed.get(6L).source());
            assertEquals(ContentSource.GENERATED, mixed.get(7L).source());
            assertEquals(ContentSource.CACHED_AI, mixed.get(8L).source());
            assertTrue(mixed.get(8L).text().startsWith("Free hit. FOUR! Batter8"));
            assertEquals(2, calls.get());
        }
    }

    @Test void invalidOutputNeverSuppliesNamesOrNumbers() {
        for (String value : List.of("nonsense", "{\"1\":\"Kohli scored 99\"}", "{\"2\":\"SIX!\"}")) {
            try (var router = new AiProviderRouter(List.of((p, d) -> value), 1000)) {
                var line = new CommentaryGenerator(router).render(List.of(ball(1,1,NONE,false,false)), true).get(1L);
                assertEquals(ContentSource.FALLBACK, line.source());
                assertFalse(line.text().contains("99"));
                assertFalse(line.text().contains("Kohli"));
            }
        }
    }
}
