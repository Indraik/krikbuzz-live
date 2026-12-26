ALTER TABLE matches ADD COLUMN next_delivery_at timestamptz;
ALTER TABLE innings
    ADD COLUMN free_hit boolean NOT NULL DEFAULT false,
    ADD COLUMN deliveries_in_over integer NOT NULL DEFAULT 0 CHECK (deliveries_in_over >= 0);

-- Restore counters if an existing running innings already has delivery history.
UPDATE innings i SET
    deliveries_in_over = COALESCE((SELECT max(b.delivery_number) FROM balls b
        WHERE b.innings_id = i.id AND b.over_number = i.legal_balls / 6 + 1), 0),
    free_hit = COALESCE((SELECT b.extra_type = 'NO_BALL' FROM balls b
        WHERE b.innings_id = i.id AND b.extra_type <> 'WIDE' ORDER BY b.seq DESC LIMIT 1), false)
WHERE i.status = 'RUNNING';
