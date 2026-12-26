CREATE TABLE users (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name varchar(100) NOT NULL CHECK (btrim(name) <> ''),
    email varchar(254) NOT NULL CHECK (email = btrim(email) AND email <> ''),
    password_hash varchar(255) NOT NULL CHECK (btrim(password_hash) <> ''),
    role varchar(16) NOT NULL CHECK (role IN ('FAN', 'ADMIN')),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_ci ON users (lower(email));

CREATE TABLE teams (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name varchar(100) NOT NULL UNIQUE,
    short_code varchar(8) NOT NULL UNIQUE,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE players (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    team_id bigint NOT NULL REFERENCES teams,
    name varchar(100) NOT NULL,
    playing_role varchar(24) NOT NULL CHECK (playing_role IN ('BATTER','BOWLER','ALL_ROUNDER','WICKET_KEEPER')),
    batting_order integer NOT NULL CHECK (batting_order BETWEEN 1 AND 11),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (team_id, batting_order)
);

CREATE TABLE matches (
    id varchar(64) PRIMARY KEY CHECK (btrim(id) <> ''),
    team_a_id bigint NOT NULL REFERENCES teams,
    team_b_id bigint NOT NULL REFERENCES teams,
    match_format varchar(16) NOT NULL CHECK (match_format IN ('T20','ODI')),
    overs_per_innings integer NOT NULL CHECK (overs_per_innings > 0),
    simulator_enabled boolean NOT NULL DEFAULT false,
    last_seq bigint NOT NULL DEFAULT 0 CHECK (last_seq >= 0),
    version bigint NOT NULL DEFAULT 0 CHECK (version >= 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CHECK (team_a_id <> team_b_id)
);

CREATE TABLE match_sessions (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    match_id varchar(64) NOT NULL REFERENCES matches,
    session_number integer NOT NULL CHECK (session_number > 0),
    status varchar(16) NOT NULL CHECK (status IN ('RUNNING','COMPLETED','ABANDONED')),
    winner_team_id bigint REFERENCES teams,
    result_description varchar(500),
    started_at timestamptz NOT NULL DEFAULT now(),
    ended_at timestamptz CHECK (ended_at >= started_at),
    UNIQUE (match_id, session_number),
    UNIQUE (match_id, id),
    CHECK ((status = 'RUNNING') = (ended_at IS NULL))
);
CREATE UNIQUE INDEX one_running_session ON match_sessions (match_id) WHERE status = 'RUNNING';

-- Carry match_id through both composite foreign keys so replay cannot cross matches.
CREATE TABLE innings (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    match_id varchar(64) NOT NULL,
    session_id bigint NOT NULL,
    innings_number integer NOT NULL CHECK (innings_number BETWEEN 1 AND 2),
    batting_team_id bigint NOT NULL REFERENCES teams,
    bowling_team_id bigint NOT NULL REFERENCES teams,
    total_runs integer NOT NULL DEFAULT 0 CHECK (total_runs >= 0),
    wickets integer NOT NULL DEFAULT 0 CHECK (wickets BETWEEN 0 AND 10),
    legal_balls integer NOT NULL DEFAULT 0 CHECK (legal_balls >= 0),
    target integer CHECK (target > 0),
    striker_id bigint REFERENCES players,
    non_striker_id bigint REFERENCES players,
    current_bowler_id bigint REFERENCES players,
    next_batter integer NOT NULL DEFAULT 3 CHECK (next_batter BETWEEN 1 AND 12),
    status varchar(16) NOT NULL CHECK (status IN ('RUNNING','COMPLETED','ABANDONED')),
    started_at timestamptz NOT NULL DEFAULT now(),
    ended_at timestamptz CHECK (ended_at >= started_at),
    version bigint NOT NULL DEFAULT 0 CHECK (version >= 0),
    FOREIGN KEY (match_id, session_id) REFERENCES match_sessions (match_id, id),
    UNIQUE (match_id, id),
    UNIQUE (session_id, innings_number),
    CHECK (batting_team_id <> bowling_team_id),
    CHECK (striker_id <> non_striker_id),
    CHECK ((status = 'RUNNING') = (ended_at IS NULL))
);

CREATE TABLE balls (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    match_id varchar(64) NOT NULL REFERENCES matches,
    innings_id bigint NOT NULL,
    seq bigint NOT NULL CHECK (seq > 0),
    over_number integer NOT NULL CHECK (over_number > 0),
    delivery_number integer NOT NULL CHECK (delivery_number > 0),
    legal_ball_count_after integer NOT NULL CHECK (legal_ball_count_after >= 0),
    striker_id bigint NOT NULL REFERENCES players,
    non_striker_id bigint NOT NULL REFERENCES players,
    bowler_id bigint NOT NULL REFERENCES players,
    batter_runs integer NOT NULL CHECK (batter_runs >= 0),
    extra_type varchar(16) NOT NULL CHECK (extra_type IN ('NONE','WIDE','NO_BALL','BYE','LEG_BYE')),
    extra_runs integer NOT NULL CHECK (extra_runs >= 0),
    total_runs integer NOT NULL CHECK (total_runs = batter_runs + extra_runs),
    is_legal boolean NOT NULL,
    is_wicket boolean NOT NULL,
    wicket_type varchar(24) CHECK (wicket_type IN ('BOWLED','CAUGHT','LBW','RUN_OUT','STUMPED','HIT_WICKET')),
    dismissed_player_id bigint REFERENCES players,
    score_after integer NOT NULL CHECK (score_after >= total_runs),
    wickets_after integer NOT NULL CHECK (wickets_after BETWEEN 0 AND 10),
    created_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (match_id, innings_id) REFERENCES innings (match_id, id),
    UNIQUE (match_id, seq),
    UNIQUE (innings_id, over_number, delivery_number),
    CHECK (striker_id <> non_striker_id AND bowler_id NOT IN (striker_id, non_striker_id)),
    CHECK ((extra_type = 'NONE') = (extra_runs = 0)),
    CHECK (extra_type IN ('NONE','NO_BALL') OR batter_runs = 0),
    CHECK (is_legal = (extra_type NOT IN ('WIDE','NO_BALL'))),
    -- Legal count before this delivery determines its one-based over.
    CHECK (legal_ball_count_after - is_legal::integer BETWEEN (over_number-1)*6 AND over_number*6-1),
    CHECK (is_wicket = (wicket_type IS NOT NULL)),
    CHECK (is_wicket = (dismissed_player_id IS NOT NULL)),
    CHECK (NOT is_wicket OR (wickets_after > 0 AND dismissed_player_id IN (striker_id, non_striker_id)))
);
