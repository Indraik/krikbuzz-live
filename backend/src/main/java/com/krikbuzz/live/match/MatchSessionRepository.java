package com.krikbuzz.live.match;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MatchSessionRepository extends JpaRepository<MatchSession, Long> {
    Optional<MatchSession> findFirstByMatchIdAndStatusOrderBySessionNumberDesc(String matchId, PlayStatus status);

    Optional<MatchSession> findFirstByMatchIdOrderBySessionNumberDesc(String matchId);

    default Optional<MatchSession> findRunningByMatchId(String matchId) {
        return findFirstByMatchIdAndStatusOrderBySessionNumberDesc(matchId, PlayStatus.RUNNING);
    }
}
