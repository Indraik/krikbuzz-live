package com.krikbuzz.live.scoring;

import java.util.Optional;
import java.util.List;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.JpaRepository;

public interface InningsRepository extends JpaRepository<Innings, Long> {
    @EntityGraph(attributePaths = {"session", "battingTeam", "bowlingTeam"})
    @Query("""
            select i from Innings i where i.session.sessionNumber =
              (select max(s.sessionNumber) from MatchSession s where s.match = i.match)
            and i.inningsNumber = (select max(j.inningsNumber) from Innings j where j.session = i.session)
            """)
    List<Innings> latestPerMatch();

    List<Innings> findBySessionIdOrderByInningsNumber(Long sessionId);

    Optional<Innings> findBySessionIdAndInningsNumber(Long sessionId, int inningsNumber);
}
