package com.krikbuzz.live.commentary;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CommentaryRepository extends JpaRepository<Commentary, Long> {
    @org.springframework.data.jpa.repository.EntityGraph(attributePaths = {"ball.innings.session"})
    java.util.List<Commentary> findByBallMatchIdAndBallSeqGreaterThanOrderByBallSeqAsc(
            String matchId, long seq, org.springframework.data.domain.Pageable page);

    @org.springframework.data.jpa.repository.Query(value = """
            select b.id from balls b where b.created_at <= :cutoff and not exists
            (select 1 from commentaries c where c.ball_id=b.id) order by b.id limit 32
            """, nativeQuery = true)
    java.util.List<Long> missing(java.time.Instant cutoff);

    Optional<Commentary> findByBallId(Long ballId);
}
