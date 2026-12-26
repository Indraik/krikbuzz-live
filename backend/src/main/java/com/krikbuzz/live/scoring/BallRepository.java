package com.krikbuzz.live.scoring;

import java.util.List;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BallRepository extends JpaRepository<Ball, Long> {
    @EntityGraph(attributePaths = {"innings.session", "striker", "nonStriker", "bowler"})
    java.util.Optional<Ball> findByMatchIdAndSeq(String matchId, long seq);

    @Query(value = """
            select coalesce((select extra_type='NO_BALL' from balls
                where match_id=:matchId and innings_id=:inningsId and seq<:seq and extra_type<>'WIDE'
                order by seq desc limit 1),false)
            """, nativeQuery = true)
    boolean freeHit(String matchId, long inningsId, long seq);

    @Query("select sum(b.totalRuns) from Ball b where b.innings.id = :inningsId and b.overNumber = :overNumber")
    Long runsInOver(long inningsId, int overNumber);

    @EntityGraph(attributePaths = {"innings.session", "striker", "nonStriker", "bowler"})
    @Query("""
        select b from Ball b where b.match.id = :matchId and b.seq > :after and b.seq <= :through
        order by b.seq
        """)
    List<Ball> replayPage(String matchId, long after, long through, Pageable limit);

    @EntityGraph(attributePaths = {"innings.session", "striker", "nonStriker", "bowler"})
    List<Ball> findByInningsSessionIdOrderBySeqAsc(Long sessionId);

    @EntityGraph(attributePaths = {"innings.session", "striker", "nonStriker", "bowler"})
    List<Ball> findByMatchIdAndSeqGreaterThanOrderBySeqAsc(String matchId, long since);
}
