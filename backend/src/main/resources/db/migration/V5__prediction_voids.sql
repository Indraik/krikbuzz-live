-- NULL points distinguish an unscored row from a zero-point result.
-- A void is terminal and must never receive a score.
ALTER TABLE predictions
    ADD COLUMN voided_at timestamptz,
    ADD CONSTRAINT prediction_void_unscored CHECK (voided_at IS NULL OR points_earned IS NULL);
