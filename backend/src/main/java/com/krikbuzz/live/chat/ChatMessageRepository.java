package com.krikbuzz.live.chat;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface ChatMessageRepository extends JpaRepository<ChatMessage, Long> {
    @EntityGraph(attributePaths = "user")
    List<ChatMessage> findByMatchIdOrderByCreatedAtDescIdDesc(String matchId, Pageable page);

    Optional<ChatMessage> findByMatchIdAndId(String matchId, long id);

    @EntityGraph(attributePaths = "user")
    @Query("""
            select m from ChatMessage m where m.match.id = :matchId
            and (m.createdAt, m.id) < (:createdAt, :id)
            order by m.createdAt desc, m.id desc
            """)
    List<ChatMessage> before(String matchId, Instant createdAt, long id, Pageable page);
}
