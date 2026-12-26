-- Run with psql -X -v ON_ERROR_STOP=1 on an isolated, freshly migrated database.
-- Rows roll back. PostgreSQL identity sequences can still advance.
BEGIN;

CREATE FUNCTION pg_temp.expect_failure(statement text, expected_state text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    BEGIN
        EXECUTE statement;
    EXCEPTION WHEN OTHERS THEN
        IF SQLSTATE = expected_state THEN RETURN; END IF;
        RAISE;
    END;
    RAISE EXCEPTION 'Expected SQLSTATE %', expected_state;
END $$;

DO $$
DECLARE
    india bigint;
    australia bigint;
    game bigint;
    frame bigint;
    fan bigint;
    first_batter bigint;
    second_batter bigint;
    bowler bigint;
BEGIN
    SELECT team_a_id, team_b_id INTO STRICT india, australia FROM matches WHERE id = 'demo';
    SELECT id INTO STRICT first_batter FROM players WHERE team_id = india AND batting_order = 1;
    SELECT id INTO STRICT second_batter FROM players WHERE team_id = india AND batting_order = 2;
    SELECT id INTO STRICT bowler FROM players WHERE team_id = australia AND batting_order = 11;

    INSERT INTO users (name, email, password_hash, role)
        VALUES ('Test', 'fan@example.invalid', '!disabled', 'FAN') RETURNING id INTO fan;
    PERFORM pg_temp.expect_failure(
        $q$INSERT INTO users (name,email,password_hash,role)
            VALUES ('Test','FAN@example.invalid','!disabled','FAN')$q$, '23505');

    INSERT INTO match_sessions (match_id, session_number, status)
        VALUES ('demo',1,'RUNNING') RETURNING id INTO game;
    PERFORM pg_temp.expect_failure(
        $q$INSERT INTO match_sessions (match_id, session_number, status)
            VALUES ('demo',2,'RUNNING')$q$, '23505');

    INSERT INTO innings (match_id,session_id,innings_number,batting_team_id,bowling_team_id,status)
        VALUES ('demo',game,1,india,australia,'RUNNING') RETURNING id INTO frame;
    INSERT INTO matches (id,team_a_id,team_b_id,match_format,overs_per_innings)
        VALUES ('other',india,australia,'T20',20);
    PERFORM pg_temp.expect_failure($q$UPDATE innings SET match_id = 'other'$q$, '23503');

    INSERT INTO balls (match_id,innings_id,seq,over_number,delivery_number,legal_ball_count_after,
        striker_id,non_striker_id,bowler_id,batter_runs,extra_type,extra_runs,total_runs,
        is_legal,is_wicket,score_after,wickets_after)
    SELECT 'demo',frame,n,1,n,legal_count,first_batter,second_batter,bowler,0,extra,runs,runs,
        legal,false,score,0
    FROM (VALUES (1,0,'WIDE',1,false,1), (2,0,'NO_BALL',1,false,2), (3,1,'NONE',0,true,2))
        AS delivery(n,legal_count,extra,runs,legal,score);
    PERFORM pg_temp.expect_failure($q$UPDATE balls SET match_id = 'other'$q$, '23503');
    PERFORM pg_temp.expect_failure('UPDATE balls SET seq = 1 WHERE seq = 2', '23505');
    PERFORM pg_temp.expect_failure('UPDATE balls SET delivery_number = 1 WHERE seq = 2', '23505');
    PERFORM pg_temp.expect_failure('UPDATE balls SET is_legal = true, legal_ball_count_after = 1 WHERE seq = 1', '23514');
    PERFORM pg_temp.expect_failure('UPDATE balls SET is_legal = true, legal_ball_count_after = 1 WHERE seq = 2', '23514');

    INSERT INTO predictions (user_id,innings_id,over_number,bucket) VALUES (fan,frame,1,'0-5');
    PERFORM pg_temp.expect_failure(
        $q$INSERT INTO predictions (user_id,innings_id,over_number,bucket)
            SELECT user_id,innings_id,over_number,'11+' FROM predictions$q$, '23505');
    PERFORM pg_temp.expect_failure($q$UPDATE predictions SET bucket = '7+'$q$, '23514');
    PERFORM pg_temp.expect_failure('UPDATE predictions SET points_earned = 2, scored_at = now()', '23514');
    PERFORM pg_temp.expect_failure('UPDATE predictions SET points_earned = 0', '23514');
    UPDATE predictions SET points_earned = 0, scored_at = now();
END $$;

ROLLBACK;
