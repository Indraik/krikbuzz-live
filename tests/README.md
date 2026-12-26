# Phase 1 checks

Run the [backend tests](../backend/src/test/java/com/krikbuzz/live/health/HealthControllerTest.java) with `.\mvnw.cmd clean test` inside backend. They use Spring MVC and the production security chain without database configuration.

## Manual browser checks

1. Start only Vite. Open the local URL and verify the unavailable message and Retry button.
2. Start Spring Boot with PostgreSQL configured. Choose Retry and verify the connected message. Confirm the network request goes to /api/health.
3. Throttle the request and verify the checking message and disabled check button. Check the five-second timeout.
4. At 320px and desktop widths, use Tab and Enter to switch themes and repeat the check. Verify visible focus and screen reader status announcements.
