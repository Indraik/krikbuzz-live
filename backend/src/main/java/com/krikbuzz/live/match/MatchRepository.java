package com.krikbuzz.live.match;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import java.util.List;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface MatchRepository extends JpaRepository<Match, String> {
    @Override
    @EntityGraph(attributePaths = {"teamA", "teamB"})
    List<Match> findAll();

    @Query("select m.lastSeq from Match m where m.id = :id")
    Optional<Long> lastSequence(String id);

    default Optional<Match> findDemo() {
        return findById("demo");
    }

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select m from Match m where m.id = :id")
    Optional<Match> findByIdForUpdate(@Param("id") String id);
}
