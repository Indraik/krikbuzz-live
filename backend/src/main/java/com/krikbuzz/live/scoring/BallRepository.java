package com.krikbuzz.live.scoring;

import java.util.List;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BallRepository extends JpaRepository<Ball, Long> {
    @EntityGraph(attributePaths = {"innings.session", "striker", "nonStriker", "bowler"})
    List<Ball> findByInningsSessionIdOrderBySeqAsc(Long sessionId);

    @EntityGraph(attributePaths = {"innings.session", "striker", "nonStriker", "bowler"})
    List<Ball> findByMatchIdAndSeqGreaterThanOrderBySeqAsc(String matchId, long since);
}
