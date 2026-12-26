package com.krikbuzz.live.ai;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import static com.krikbuzz.live.ai.AiProviderRouter.Feature.*;

/** The database enforces daily caps. Only the pacing timer is process-local. */
@Component
public class DailyBudget {
    private final JdbcTemplate db;
    private final Clock clock;
    private final Map<String, Instant> nextCommentary = new ConcurrentHashMap<>();

    @Autowired
    public DailyBudget(JdbcTemplate db) {
        this(db, Clock.systemUTC());
    }

    DailyBudget(JdbcTemplate db, Clock clock) {
        this.db = db;
        this.clock = clock;
    }

    public boolean acquire(String provider, int daily, AiProviderRouter.Feature feature) {
        if (daily <= 0) return false;
        int quarter = daily / 4;
        int ask = daily >= 2 ? Math.max(1, quarter) : 0;
        // Keep the existing shared row so an upgrade cannot reset today's usage.
        int limit = switch (feature) {
            case CHAT -> daily - quarter - ask;
            case ASK -> ask;
            case BACKGROUND -> quarter - Math.max(1, quarter / 4);
            case SUMMARY -> quarter;
        };
        if (limit <= 0) return false;
        if (feature == BACKGROUND && clock.instant().isBefore(nextCommentary.getOrDefault(provider, Instant.MIN)))
            return false;
        String pool = feature == SUMMARY ? BACKGROUND.name() : feature.name();
        var attempts = db.queryForList("""
                insert into ai_daily_usage (utc_day, provider, pool, attempts)
                values ((current_timestamp at time zone 'UTC')::date, ?, ?, 1)
                on conflict (utc_day, provider, pool) do update
                set attempts = ai_daily_usage.attempts + 1
                where ai_daily_usage.attempts < ?
                returning attempts
                """, Integer.class, provider, pool, limit);
        // Allow two initial pattern requests, then pace misses including invalid or failed responses.
        // The router serializes admission per provider. Interactive calls and recaps bypass this timer.
        if (feature == BACKGROUND && (attempts.isEmpty() || attempts.getFirst() >= 2)) {
            nextCommentary.put(provider, clock.instant().plus(Duration.ofMinutes(15)));
        }
        return !attempts.isEmpty();
    }
}
