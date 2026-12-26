-- Small durable counters survive application updates and VM restarts.
CREATE TABLE ai_daily_usage (
    utc_day date NOT NULL,
    provider varchar(16) NOT NULL,
    pool varchar(16) NOT NULL,
    attempts integer NOT NULL CHECK (attempts > 0),
    PRIMARY KEY (utc_day, provider, pool)
);
