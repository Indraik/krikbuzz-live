# Krikbuzz Live development rules

- Keep a modular monolith with feature-based backend packages. Separate controllers, services and repositories. Use DTOs at API boundaries and put business logic in services.
- Preserve the exact competition contracts below. Use native WebSocket JSON messages. Never introduce STOMP or Socket.IO.
- Treat PostgreSQL as the source of truth. Use transactions for critical operations.
- Never block score delivery on AI processing. Never invent statistics in AI answers.
- Keep all secrets out of the frontend and version control.
- Build responsive, accessible interfaces for both light and dark themes.
- Test each completed feature. Update documentation and TASKS.md after each phase. Claim completion only for implemented features.
- Avoid unnecessary dependencies and overengineering.

## Competition contracts

Only the first route is implemented in Phase 1. It is public and returns HTTP 200 with `{"status":"ok"}`. The planned always-live match ID is `demo`.

```text
GET /api/health
POST /api/auth/signup
POST /api/auth/login
GET /api/matches
GET /api/matches/{id}/balls?since={seq}
WS /ws?matchId={id}&since={seq}
POST /api/matches/{id}/predictions
GET /api/matches/{id}/leaderboard
POST /api/matches/{id}/chat
POST /api/matches/{id}/ask
POST /api/matches/{id}/simulate
```
