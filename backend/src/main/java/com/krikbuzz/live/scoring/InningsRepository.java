package com.krikbuzz.live.scoring;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface InningsRepository extends JpaRepository<Innings, Long> {
    Optional<Innings> findBySessionIdAndInningsNumber(Long sessionId, int inningsNumber);
}
