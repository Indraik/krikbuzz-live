package com.krikbuzz.live.summary;

import org.springframework.data.jpa.repository.JpaRepository;

public interface InningsSummaryRepository extends JpaRepository<InningsSummary, Long> {
    java.util.Optional<InningsSummary> findByInningsId(long id);

    @org.springframework.data.jpa.repository.Query(value = """
            select i.id from innings i where i.status='COMPLETED' and i.ended_at <= :cutoff and not exists
            (select 1 from innings_summaries s where s.innings_id=i.id) order by i.id limit 4
            """, nativeQuery = true)
    java.util.List<Long> missing(java.time.Instant cutoff);
}
