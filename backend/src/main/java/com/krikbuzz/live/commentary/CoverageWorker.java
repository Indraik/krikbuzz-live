package com.krikbuzz.live.commentary;

import com.krikbuzz.live.ai.AiProviderRouter;
import com.krikbuzz.live.event.*;
import com.krikbuzz.live.scoring.ScorecardService;
import com.krikbuzz.live.summary.SummaryGenerator;
import jakarta.annotation.PreDestroy;
import java.util.*;
import java.util.concurrent.*;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

@Component
public class CoverageWorker {
    public record Update(String type, String matchId, long after, Object payload) {}
    private final CoverageStore store;
    private final CommentaryGenerator commentary;
    private final SummaryGenerator summaries;
    private final ScorecardService scores;
    private final ApplicationEventPublisher publisher;
    private final AiProviderRouter router;
    private final BlockingQueue<BallCommittedEvent> deliveries = new ArrayBlockingQueue<>(256);
    private final Queue<BallCommittedEvent> completed = new ArrayBlockingQueue<>(16);
    private final ExecutorService worker = new ThreadPoolExecutor(1, 1, 0, TimeUnit.SECONDS,
            new ArrayBlockingQueue<>(1), Thread.ofPlatform().daemon().name("coverage").factory());

    public CoverageWorker(CoverageStore store, CommentaryGenerator commentary, SummaryGenerator summaries,
                          ScorecardService scores, ApplicationEventPublisher publisher, AiProviderRouter router) {
        this.store = store;
        this.commentary = commentary;
        this.summaries = summaries;
        this.scores = scores;
        this.publisher = publisher;
        this.router = router;
    }

    // The simulator publishes both events after commit. Overflow is repaired from PostgreSQL.
    @EventListener public void delivery(BallCommittedEvent ball) { deliveries.offer(ball); }
    @EventListener public void innings(InningsCompletedEvent event) { completed.offer(event.lastBall()); }
    @EventListener(ApplicationReadyEvent.class) public void start() { worker.execute(this::run); }

    private void run() {
        long nextRepair = System.nanoTime();
        while (!worker.isShutdown()) {
            try {
                var end = completed.poll();
                if (end != null) recap(end);
                if (System.nanoTime() - nextRepair >= 0 && completed.isEmpty()) {
                    nextRepair = System.nanoTime() + TimeUnit.SECONDS.toNanos(30);
                    int repaired = recap(null);
                    if (write(List.of()) == 32 || repaired == 4) nextRepair = System.nanoTime() + TimeUnit.SECONDS.toNanos(1);
                }
                var first = deliveries.poll(500, TimeUnit.MILLISECONDS);
                if (first == null) continue;
                var batch = new ArrayList<BallCommittedEvent>();
                batch.add(first);
                deliveries.drainTo(batch, 3);
                write(batch);
            } catch (InterruptedException stopped) {
                Thread.currentThread().interrupt();
                return;
            } catch (RuntimeException failure) {
                router.count("workerFailures");
            }
        }
    }

    private int write(List<BallCommittedEvent> events) {
        var pending = store.pending(events);
        if (pending.isEmpty()) return 0;
        var lines = commentary.render(pending, !events.isEmpty());
        store.save(lines);
        for (var d : pending) {
            var line = lines.get(d.id());
            router.count(line.source().name());
            if (!events.isEmpty()) publisher.publishEvent(new Update("commentary", d.ball().matchId(), line.ballSeq(), line));
        }
        return pending.size();
    }

    private int recap(BallCommittedEvent end) {
        var frames = store.finished(end);
        for (var frame : frames) {
            var snapshot = scores.snapshot(frame.match(), frame.session());
            var recap = summaries.create(snapshot, frame.number(), end != null);
            store.save(frame.id(), recap);
            if (end != null) publisher.publishEvent(new Update("innings_summary", frame.match(), frame.after(), recap));
        }
        return frames.size();
    }

    @PreDestroy
    void stop() throws InterruptedException {
        worker.shutdownNow();
        worker.awaitTermination(5, TimeUnit.SECONDS);
    }
}
