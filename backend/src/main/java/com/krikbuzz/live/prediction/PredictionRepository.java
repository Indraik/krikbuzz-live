package com.krikbuzz.live.prediction;

import java.time.Instant;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface PredictionRepository extends JpaRepository<Prediction, Long> {
    boolean existsByUserIdAndInningsIdAndOverNumber(Long userId, Long inningsId, int overNumber);

    @Query("""
        select p from Prediction p where p.innings.id = :inningsId and p.overNumber = :overNumber
        and p.pointsEarned is null and p.voidedAt is null
        """)
    List<Prediction> findByInningsIdAndOverNumberAndPointsEarnedIsNull(Long inningsId, int overNumber);

    @Modifying
    @Query(value = """
        update predictions
           set points_earned = case bucket when '0-5' then :low when '6-10' then :middle else :high end,
               scored_at = :now
         where innings_id = :inningsId and over_number = :overNumber
           and points_earned is null and voided_at is null
        """, nativeQuery = true)
    int score(long inningsId, int overNumber, int low, int middle, int high, Instant now);

    @Modifying
    @Query(value = """
        update predictions set voided_at = :now where innings_id = :inningsId and over_number > :lastOver
        and points_earned is null and voided_at is null
        """, nativeQuery = true)
    int voidFuture(long inningsId, int lastOver, Instant now);

    interface Standing {
        long getUserId();
        String getName();
        long getPoints();
        long getCorrectPredictions();
        long getTotalPredictions();
    }

    @Query(value = """
        select p.user_id as "userId", u.name, sum(p.points_earned) as points,
               count(*) filter (where p.points_earned = 10) as "correctPredictions",
               count(*) as "totalPredictions"
          from predictions p join innings i on i.id = p.innings_id join users u on u.id = p.user_id
         where i.session_id = :sessionId and p.points_earned is not null
         group by p.user_id, u.name
         order by points desc, "correctPredictions" desc, p.user_id asc
        """, nativeQuery = true)
    List<Standing> standings(long sessionId);

    interface HistoryRow {
        long getId();
        int getInnings();
        int getOverNumber();
        String getBucket();
        Integer getActualRuns();
        Integer getPointsEarned();
        boolean getVoided();
    }

    @Query(value = """
        select p.id, i.innings_number as innings, p.over_number as "overNumber", p.bucket,
               p.points_earned as "pointsEarned", (p.voided_at is not null) as voided,
               case when p.points_earned is not null then
                 (select cast(sum(b.total_runs) as integer) from balls b
                    where b.innings_id = p.innings_id and b.over_number = p.over_number)
               end as "actualRuns"
          from predictions p join innings i on i.id = p.innings_id
         where i.session_id = :sessionId and p.user_id = :userId
         order by i.innings_number, p.over_number
        """, nativeQuery = true)
    List<HistoryRow> history(long sessionId, long userId);
}
