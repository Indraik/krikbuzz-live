CREATE TABLE predictions (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id bigint NOT NULL REFERENCES users,
    innings_id bigint NOT NULL REFERENCES innings,
    over_number integer NOT NULL CHECK (over_number > 0),
    bucket varchar(4) NOT NULL CHECK (bucket IN ('0-5','6-10','11+')),
    points_earned integer CHECK (points_earned IN (0,3,10)),
    created_at timestamptz NOT NULL DEFAULT now(),
    scored_at timestamptz,
    CHECK ((points_earned IS NULL) = (scored_at IS NULL)),
    UNIQUE (user_id, innings_id, over_number)
);
CREATE INDEX predictions_pending ON predictions (innings_id, over_number) WHERE points_earned IS NULL;
CREATE INDEX predictions_standings ON predictions (innings_id, user_id)
    INCLUDE (points_earned) WHERE points_earned IS NOT NULL;

-- Only approved messages may be persisted by the future chat service.
CREATE TABLE chat_messages (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    match_id varchar(64) NOT NULL REFERENCES matches,
    user_id bigint NOT NULL REFERENCES users,
    text varchar(500) NOT NULL CHECK (text ~ '[^[:space:]]'),
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX chat_recent ON chat_messages (match_id, created_at DESC, id DESC);

CREATE TABLE commentaries (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ball_id bigint NOT NULL UNIQUE REFERENCES balls,
    commentary_text text NOT NULL CHECK (btrim(commentary_text) <> ''),
    source varchar(16) NOT NULL CHECK (source IN ('GENERATED','CACHED_AI','FALLBACK')),
    model_name varchar(128),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE innings_summaries (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    innings_id bigint NOT NULL UNIQUE REFERENCES innings,
    summary_text text NOT NULL CHECK (btrim(summary_text) <> ''),
    highlight_one text NOT NULL CHECK (btrim(highlight_one) <> ''),
    highlight_two text NOT NULL CHECK (btrim(highlight_two) <> ''),
    highlight_three text NOT NULL CHECK (btrim(highlight_three) <> ''),
    source varchar(16) NOT NULL CHECK (source IN ('GENERATED','CACHED_AI','FALLBACK')),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE push_subscriptions (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id bigint NOT NULL REFERENCES users,
    endpoint varchar(2048) NOT NULL UNIQUE CHECK (btrim(endpoint) <> ''),
    p256dh varchar(255) NOT NULL CHECK (btrim(p256dh) <> ''),
    auth varchar(255) NOT NULL CHECK (btrim(auth) <> ''),
    created_at timestamptz NOT NULL DEFAULT now()
);
