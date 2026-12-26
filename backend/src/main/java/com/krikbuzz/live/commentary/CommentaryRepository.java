package com.krikbuzz.live.commentary;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CommentaryRepository extends JpaRepository<Commentary, Long> {
    Optional<Commentary> findByBallId(Long ballId);
}
