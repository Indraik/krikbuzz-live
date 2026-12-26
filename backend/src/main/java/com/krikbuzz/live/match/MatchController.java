package com.krikbuzz.live.match;

import com.krikbuzz.live.event.BallCommittedEvent;
import com.krikbuzz.live.scoring.ScorecardService;
import com.krikbuzz.live.simulation.SimulationService;
import java.util.List;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/matches")
public class MatchController {
    private final ScorecardService scores;
    private final SimulationService simulator;

    public MatchController(ScorecardService scores, SimulationService simulator) {
        this.scores = scores;
        this.simulator = simulator;
    }

    @GetMapping
    public List<ScorecardService.Summary> matches() {
        return scores.matches();
    }

    public record Replay(List<BallCommittedEvent> balls) {}

    @GetMapping("/{id}/balls")
    public Replay replay(@PathVariable String id, @RequestParam(defaultValue = "0") long since) {
        return new Replay(scores.replay(id, since));
    }

    @GetMapping("/{id}/scorecard")
    public ScorecardService.Scorecard scorecard(@PathVariable String id) {
        return scores.scorecard(id);
    }

    @PostMapping("/{id}/simulate")
    public BallCommittedEvent simulate(@PathVariable String id) {
        return simulator.advance(id, true);
    }
}
