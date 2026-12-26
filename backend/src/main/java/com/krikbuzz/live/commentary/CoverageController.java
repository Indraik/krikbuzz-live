package com.krikbuzz.live.commentary;

import com.krikbuzz.live.ai.AiProviderRouter;
import com.krikbuzz.live.summary.SummaryGenerator.Recap;
import java.util.Map;
import org.springframework.web.bind.annotation.*;

@RestController
public class CoverageController {
    private final CoverageStore store;
    private final AiProviderRouter router;

    public CoverageController(CoverageStore store, AiProviderRouter router) {
        this.store = store;
        this.router = router;
    }

    @GetMapping("/api/matches/{id}/commentary")
    public CoverageStore.History history(@PathVariable String id, @RequestParam(defaultValue = "0") long since,
                                         @RequestParam(defaultValue = "50") int limit) {
        return store.history(id, since, limit);
    }

    @GetMapping("/api/matches/{id}/innings/{innings}/summary")
    public Recap summary(@PathVariable String id, @PathVariable int innings, @RequestParam(required = false) Long sessionId) {
        return store.summary(id, innings, sessionId);
    }

    @GetMapping("/api/ai/diagnostics")
    public Map<String, Long> counters() { return router.counters(); }
}
