# Architecture

## Current implementation

The React application checks GET /api/health on page load and manual retry. Spring Security permits this route and protects the rest. The health response measures HTTP reachability. Startup runs Flyway and Hibernate validation against PostgreSQL. Phase 2 adds 12 tables, entities and repositories. Only the health controller is public. No accounts, simulation, chat processing or AI calls are implemented.

## Planned modular monolith

Solid arrows show implemented paths. Dotted arrows show future work. The boxes inside Spring Boot represent modules in one deployment.

```mermaid
flowchart LR
  UI[React client] -->|GET /api/health via Vite| Health
  subgraph Spring Boot
    Health[Security and MVC health]
    API[Feature controllers and JWT]
    Game[Match simulation and replay]
    Fans[Predictions, leaderboard and chat]
    Socket[Native WebSocket delivery]
    AI[Asynchronous AI processing]
    Storage[Flyway and JPA]
  end
  Storage --> PG[(PostgreSQL)]
  UI -.-> API
  API -.-> Game
  API -.-> Fans
  API -.-> AI
  Game -.-> Storage
  Fans -.-> Storage
  Game -.-> Socket
  Game -.-> AI
  AI -.-> Socket
  Fans -.-> Socket
  Socket -.-> Redis[(Redis Pub/Sub)]
  Socket -.-> UI
```

## Implemented PostgreSQL model

Flyway V1 creates core tables, V2 adds engagement and V3 creates a fixed demonstration lineup of 11 players per team and one T20 fixture. These are illustrative lineups. New schema changes require new migrations. All timestamps use TIMESTAMPTZ and map to Instant. All primary keys except matches.id are BIGINT identities. Foreign keys retain history without cascading deletes.

```mermaid
erDiagram
  teams ||--o{ players : fields
  teams ||--o{ matches : "team A or B"
  matches ||--o{ match_sessions : repeats
  teams o|--o{ match_sessions : wins
  match_sessions ||--o{ innings : contains
  teams ||--o{ innings : "bats or bowls"
  players o|--o{ innings : "current participants"
  matches ||--o{ balls : sequences
  innings ||--o{ balls : records
  players ||--o{ balls : "batters and bowler"
  users ||--o{ predictions : submits
  innings ||--o{ predictions : scopes
  users ||--o{ chat_messages : writes
  matches ||--o{ chat_messages : hosts
  balls ||--o| commentaries : describes
  innings ||--o| innings_summaries : summarizes
  users ||--o{ push_subscriptions : registers
```

### Match lifetime and replay

`matches.id` is a persistent string. The seeded `demo` row starts with 20 overs, simulation enabled and last_seq zero. Each future game adds a numbered match_sessions row, leaving the match and sequence intact. A partial unique index permits one RUNNING session per match. Each session has unique innings numbers 1 and 2. Composite foreign keys carry match_id through sessions, innings and deliveries, preventing cross-match references. The extra unique pairs (match_id, id) support those keys.

For each future delivery, open one transaction and call MatchRepository.findByIdForUpdate to obtain a pessimistic write lock. Increment the locked last_seq, insert the ball with that sequence and update the innings and match in the same transaction. Publish only after commit. Never allocate with MAX(seq) + 1. Match and Innings also carry optimistic versions. The simulator must verify participant membership, batting order and continuity against preceding state. next_batter is one-based with 12 meaning the lineup is exhausted.

Overs start at **1** in both balls and predictions. delivery_number starts at 1 each over and increments for every physical delivery. A wide or no-ball adds extras and leaves the cumulative legal_ball_count_after unchanged. Byes and leg byes count as legal. The over is floor(legal balls before delivery / 6) + 1. Each row records both batters, bowler, runs, extras, dismissal, resulting score and wickets. The unique (match_id, seq) index serves ascending replay after a cursor. The unique (innings_id, over_number, delivery_number) index serves ordered innings history.

### Engagement and lookups

- A unique lower(email) index matches the repository lookup. Future account creation must store only password hashes. Subscription endpoints are unique. Keep endpoint, p256dh, auth and password hashes out of DTOs and logs.
- One prediction per (user_id, innings_id, over_number) is enforced by its unique index. Buckets are exactly 0-5, 6-10 and 11+. Unscored points and scored_at are both NULL. Settled points are 0, 3 or 10. Partial indexes cover pending predictions by innings and over, and scored rows by innings and user including points. Sum predictions for standings. There is no leaderboard table.
- Store only approved chat messages of 1–500 characters. Future moderation runs before insertion. Recent history uses match_id then descending created_at and id to break ties.
- Unique ball_id limits commentary to one row per ball. Unique innings_id limits summaries to one per innings with three required highlights. Sources distinguish GENERATED, CACHED_AI and FALLBACK.

## Planned modules

- Identity will provide FAN and ADMIN permissions. Feature controllers will exchange DTOs and delegate business rules and transaction boundaries to services. Repositories will handle persistence.
- Matches will maintain the always-live `demo` match. Store deliveries with a unique match ID and sequence pair. Commit each ball and score change together before publishing. Read missed deliveries in sequence from PostgreSQL on reconnect.
- Prediction services will settle overs. Chat services will moderate and rate-limit submissions.
- Native WebSocket JSON will deliver scores and chat. Redis Pub/Sub will relay events across instances. PostgreSQL remains authoritative because Pub/Sub cannot replay missed events.
- AI commentary and summaries will run asynchronously after score updates. Ground Q&A in stored match facts and acknowledge missing evidence. Provider errors must never delay scoring.
- The React client will add live views, offline support, notifications and voice input in later phases.

## Trade-offs

A single deployment simplifies transactions and local development while coupling module releases. Feature packages keep ownership clear. Flyway and Hibernate validation make schema changes explicit and require a configured database at startup. Focused MVC tests keep the health contract testable independently but leave database startup to integration testing. Asynchronous AI can arrive late, so future outputs should reference the relevant match and sequence.

See [API contracts](AGENTS.md) and [phase tracking](TASKS.md).
