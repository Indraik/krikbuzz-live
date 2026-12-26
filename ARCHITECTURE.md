# Architecture

## Current implementation

The React application checks GET /api/health on page load and manual retry. The health response measures HTTP reachability. Startup runs Flyway and Hibernate validation against PostgreSQL. Phase 2 adds 12 tables, entities and repositories. Phase 3 implements backend signup, login, current-user lookup and role-based authorization. The frontend has no account screens yet.

## Authentication and authorization

1. Public POST /api/auth/signup accepts name, email and password. DTOs strip surrounding whitespace from names and email and lowercase email using Locale.ROOT. Bean Validation enforces length and format. BCrypt receives the original password only after the UTF-8 byte limit check. Public signup always inserts FAN and ignores client role input.
2. Signup uses a transaction and PostgreSQL ON CONFLICT (lower(email)) DO NOTHING. The unique index resolves concurrent submissions. A losing signup returns 409. The optional admin runner uses the same insert policy and leaves all existing rows unchanged, even across simultaneous starts.
3. Public POST /api/auth/login performs a case-insensitive lookup and BCrypt comparison, using a dummy hash for an unknown account. Both invalid cases return the same 401. Both successful flows issue a fresh JWT and a DTO containing only id, email, name and role.
4. Spring Security's Nimbus encoder signs HS256 tokens with the Base64-decoded JWT_SECRET. Claims include issuer https://krikbuzz.live, user ID as subject, issue time, expiry, unique token ID and role. The resource server verifies HS256, signature, issuer, required expiry with zero clock skew, positive user ID and recognized role. Keep instance clocks synchronized.
5. The role maps to ROLE_FAN or ROLE_ADMIN. GET /api/auth/me uses the verified subject to load current account details. Other authorization decisions use issued claims until expiration. There is no revocation store. Rotating the shared key invalidates all outstanding tokens.

| Access | Method and paths |
| --- | --- |
| Public | GET /api/health, POST /api/auth/signup, POST /api/auth/login |
| Public, future handlers | GET /api/matches, GET /api/matches/*/balls, GET /api/matches/*/leaderboard, GET /ws |
| Authenticated | GET /api/auth/me and all otherwise unmatched routes |
| Authenticated, future handlers | POST /api/matches/*/predictions, POST /api/matches/*/chat, POST /api/matches/*/ask |
| ADMIN, future handler | POST /api/matches/*/simulate |

Security is stateless. No form login, HTTP Basic or cookie session supplies authentication. CSRF protection is disabled for this explicit bearer-header flow. Revisit that decision if browser-managed authentication is introduced. Explicit CORS origins allow GET, POST and preflight with Authorization and Content-Type headers. Credentialed CORS is disabled. Filter and MVC failures use a numeric status and a safe message without exception details.

## Planned modular monolith

Solid arrows show implemented paths. Dotted arrows show future work. The boxes inside Spring Boot represent modules in one deployment.

```mermaid
flowchart LR
  UI[React client] -->|GET /api/health via Vite| Health
  subgraph Spring Boot
    Health[Security and MVC health]
    API[Auth controller and JWT]
    Game[Match simulation and replay]
    Fans[Predictions, leaderboard and chat]
    Socket[Native WebSocket delivery]
    AI[Asynchronous AI processing]
    Storage[Flyway and JPA]
  end
  Storage --> PG[(PostgreSQL)]
  Client[HTTP client] --> API
  API --> Storage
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

- A unique lower(email) index matches the repository lookup. Accounts store only BCrypt hashes. Subscription endpoints are unique. Keep endpoint, p256dh, auth and password hashes out of DTOs and logs.
- One prediction per (user_id, innings_id, over_number) is enforced by its unique index. Buckets are exactly 0-5, 6-10 and 11+. Unscored points and scored_at are both NULL. Settled points are 0, 3 or 10. Partial indexes cover pending predictions by innings and over, and scored rows by innings and user including points. Sum predictions for standings. There is no leaderboard table.
- Store only approved chat messages of 1–500 characters. Future moderation runs before insertion. Recent history uses match_id then descending created_at and id to break ties.
- Unique ball_id limits commentary to one row per ball. Unique innings_id limits summaries to one per innings with three required highlights. Sources distinguish GENERATED, CACHED_AI and FALLBACK.

## Planned modules

- Future feature controllers will exchange DTOs and delegate business rules and transaction boundaries to services. Repositories will handle persistence.
- Matches will maintain the always-live `demo` match. Store deliveries with a unique match ID and sequence pair. Commit each ball and score change together before publishing. Read missed deliveries in sequence from PostgreSQL on reconnect.
- Prediction services will settle overs. Chat services will moderate and rate-limit submissions.
- Native WebSocket JSON will deliver scores and chat. Redis Pub/Sub will relay events across instances. PostgreSQL remains authoritative because Pub/Sub cannot replay missed events.
- AI commentary and summaries will run asynchronously after score updates. Ground Q&A in stored match facts and acknowledge missing evidence. Provider errors must never delay scoring.
- The React client will add live views, offline support, notifications and voice input in later phases.

## Trade-offs

A single deployment simplifies transactions and local development while coupling module releases. Feature packages keep ownership clear. Flyway and Hibernate validation make schema changes explicit and require a configured database at startup. Focused MVC tests keep the health contract testable independently but leave database startup to integration testing. Asynchronous AI can arrive late, so future outputs should reference the relevant match and sequence.

See [API contracts](AGENTS.md) and [phase tracking](TASKS.md).
