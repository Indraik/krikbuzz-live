package com.krikbuzz.live.realtime;

import com.krikbuzz.live.event.BallCommittedEvent;
import com.krikbuzz.live.match.MatchRepository;
import com.krikbuzz.live.scoring.BallRepository;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class ReplayService {
    static final int PAGE_SIZE = 128;
    private final MatchRepository matches;
    private final BallRepository balls;

    public ReplayService(MatchRepository matches, BallRepository balls) {
        this.matches = matches;
        this.balls = balls;
    }

    public Optional<Long> highWater(String matchId) {
        return matches.lastSequence(matchId);
    }

    // Resolve lazy fields inside this short transaction, before the writer touches the socket.
    public List<BallCommittedEvent> page(String matchId, long after, long through) {
        return balls.replayPage(matchId, after, through, PageRequest.of(0, PAGE_SIZE))
                .stream().map(BallCommittedEvent::from).toList();
    }
}
