package com.krikbuzz.live.ai;

import java.time.*;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import static com.krikbuzz.live.ai.AiProviderRouter.Feature.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class DailyBudgetTest {
    @Test void commentaryIsPacedAfterWarmupWithoutThrottlingOtherFeatures() {
        var clock = mock(Clock.class);
        when(clock.instant()).thenReturn(Instant.EPOCH);
        var db = mock(JdbcTemplate.class);
        when(db.queryForList(anyString(), eq(Integer.class), anyString(), anyString(), anyInt()))
                .thenReturn(List.of(1)).thenReturn(List.of(2));
        var budget = new DailyBudget(db, clock);
        assertTrue(budget.acquire("groq", 80, BACKGROUND));
        assertTrue(budget.acquire("groq", 80, BACKGROUND));
        when(clock.instant()).thenReturn(Instant.EPOCH.plusSeconds(899));
        assertFalse(budget.acquire("groq", 80, BACKGROUND));
        assertTrue(budget.acquire("gemini", 20, BACKGROUND));
        for (var feature : List.of(ASK, CHAT, SUMMARY)) assertTrue(budget.acquire("groq", 80, feature));
        when(clock.instant()).thenReturn(Instant.EPOCH.plusSeconds(900));
        assertTrue(budget.acquire("groq", 80, BACKGROUND));
    }
}
