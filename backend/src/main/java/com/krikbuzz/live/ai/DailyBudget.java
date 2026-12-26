package com.krikbuzz.live.ai;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** Charge before HTTP, including failed attempts. Each statement commits independently on a provider worker. */
@Component
public class DailyBudget {
    private final JdbcTemplate db;

    public DailyBudget(JdbcTemplate db) {
        this.db = db;
    }

    public boolean acquire(String provider, int daily, AiProviderRouter.Feature feature) {
        int quarter = daily / 4;
        int ask = daily >= 2 ? Math.max(1, quarter) : 0;
        int limit = switch (feature) {
            case CHAT -> daily - quarter - ask;
            case ASK -> ask;
            case BACKGROUND, SUMMARY -> quarter;
        };
        if (limit <= 0) return false;
        String pool = feature == AiProviderRouter.Feature.SUMMARY ? "BACKGROUND" : feature.name();
        return db.update("""
                insert into ai_daily_usage (utc_day, provider, pool, attempts)
                values ((current_timestamp at time zone 'UTC')::date, ?, ?, 1)
                on conflict (utc_day, provider, pool) do update
                set attempts = ai_daily_usage.attempts + 1
                where ai_daily_usage.attempts < ?
                """, provider, pool, limit) == 1;
    }
}
