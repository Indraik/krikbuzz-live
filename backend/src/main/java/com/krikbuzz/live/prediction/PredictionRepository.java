package com.krikbuzz.live.prediction;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PredictionRepository extends JpaRepository<Prediction, Long> {
    boolean existsByUserIdAndInningsIdAndOverNumber(Long userId, Long inningsId, int overNumber);

    List<Prediction> findByInningsIdAndOverNumberAndPointsEarnedIsNull(Long inningsId, int overNumber);
}
