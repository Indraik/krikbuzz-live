package com.krikbuzz.live.question;

import com.krikbuzz.live.event.BallCommittedEvent.Participant;
import com.krikbuzz.live.scoring.ScorecardService;
import com.krikbuzz.live.team.PlayerRepository;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class MatchFactsService {
    public record Facts(ScorecardService.Snapshot snapshot, List<Participant> roster) {}
    private final ScorecardService scores;
    private final PlayerRepository players;

    public MatchFactsService(ScorecardService scores, PlayerRepository players) {
        this.scores = scores;
        this.players = players;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Facts read(String id) {
        var snapshot = scores.snapshot(id, null);
        var match = snapshot.card().match();
        var roster = List.of(match.teamA(), match.teamB()).stream()
                .flatMap(side -> players.findByTeamIdOrderByBattingOrder(side.id()).stream())
                .map(Participant::of).toList();
        return new Facts(snapshot, roster);
    }
}
