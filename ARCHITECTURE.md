# Architecture

## Current implementation

The React application checks GET /api/health on page load and manual retry. The health response measures HTTP reachability. Startup runs Flyway and Hibernate validation against PostgreSQL. Phase 2 adds 12 tables, entities and repositories. Phase 3 implements backend signup, login, current-user lookup and role-based authorization. Phase 4 adds the scoring engine, simulator and public match reads. Phase 5 adds native WebSocket delivery and ordered replay.

## Authentication and authorization

1. Public POST /api/auth/signup accepts name, email and password. DTOs strip surrounding whitespace from names and email and lowercase email using Locale.ROOT. Bean Validation enforces length and format. BCrypt receives the original password only after the UTF-8 byte limit check. Public signup always inserts FAN and ignores client role input.
2. Signup uses a transaction and PostgreSQL ON CONFLICT (lower(email)) DO NOTHING. The unique index resolves concurrent submissions. A losing signup returns 409. The optional admin runner uses the same insert policy and leaves all existing rows unchanged, even across simultaneous starts.
3. Public POST /api/auth/login performs a case-insensitive lookup and BCrypt comparison, using a dummy hash for an unknown account. Both invalid cases return the same 401. Both successful flows issue a fresh JWT and a DTO containing only id, email, name and role.
4. Spring Security's Nimbus encoder signs HS256 tokens with the Base64-decoded JWT_SECRET. Claims include issuer https://krikbuzz.live, user ID as subject, issue time, expiry, unique token ID and role. The resource server verifies HS256, signature, issuer, required expiry with zero clock skew, positive user ID and recognized role. Keep instance clocks synchronized.
5. The role maps to ROLE_FAN or ROLE_ADMIN. GET /api/auth/me uses the verified subject to load current account details. Other authorization decisions use issued claims until expiration. There is no revocation store. Rotating the shared key invalidates all outstanding tokens.

| Access | Method and paths |
| --- | --- |
| Public | GET /api/health, POST /api/auth/signup, POST /api/auth/login |
| Public | GET /api/matches, GET /api/matches/*/balls, GET /api/matches/*/scorecard |
| Public | GET /ws (native WebSocket upgrade) |
| Public, future handlers | GET /api/matches/*/leaderboard |
| Authenticated | GET /api/auth/me and all otherwise unmatched routes |
| Authenticated, future handlers | POST /api/matches/*/predictions, POST /api/matches/*/chat, POST /api/matches/*/ask |
| ADMIN | POST /api/matches/*/simulate |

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
  Client --> Game
  Scheduler --> Game
  Game --> Events[After-commit events]
  API -.-> Fans
  API -.-> AI
  Game --> Storage
  Fans -.-> Storage
  Events --> Socket
  Events -.-> AI
  AI -.-> Socket
  Fans -.-> Socket
  Socket -.-> Redis[(Redis Pub/Sub)]
  Socket --> Client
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

`matches.id` is a persistent string. The seeded `demo` row starts with 20 overs, simulation enabled and last_seq zero. Each game adds a numbered match_sessions row, leaving the match and sequence intact. A partial unique index permits one RUNNING session per match. Each session has unique innings numbers 1 and 2. Composite foreign keys carry match_id through sessions, innings and deliveries, preventing cross-match references. The extra unique pairs (match_id, id) support those keys.

For each delivery, open one transaction and call MatchRepository.findByIdForUpdate to obtain a pessimistic write lock. Increment the locked last_seq, insert the ball with that sequence and update the innings and match in the same transaction. Publish only after commit. Never allocate with MAX(seq) + 1. Match and Innings also carry optimistic versions. The simulator must verify participant membership, batting order and continuity against preceding state. next_batter is one-based with 12 meaning the lineup is exhausted.

Overs start at **1** in both balls and predictions. delivery_number starts at 1 each over and increments for every physical delivery. A wide or no-ball adds extras and leaves the cumulative legal_ball_count_after unchanged. Byes and leg byes count as legal. The over is floor(legal balls before delivery / 6) + 1. Each row records both batters, bowler, runs, extras, dismissal, resulting score and wickets. The unique (match_id, seq) index serves ascending replay after a cursor. The unique (innings_id, over_number, delivery_number) index serves ordered innings history.

### Engagement and lookups

- A unique lower(email) index matches the repository lookup. Accounts store only BCrypt hashes. Subscription endpoints are unique. Keep endpoint, p256dh, auth and password hashes out of DTOs and logs.
- One prediction per (user_id, innings_id, over_number) is enforced by its unique index. Buckets are exactly 0-5, 6-10 and 11+. Unscored points and scored_at are both NULL. Settled points are 0, 3 or 10. Partial indexes cover pending predictions by innings and over, and scored rows by innings and user including points. Sum predictions for standings. There is no leaderboard table.
- Store only approved chat messages of 1–500 characters. Future moderation runs before insertion. Recent history uses match_id then descending created_at and id to break ties.
- Unique ball_id limits commentary to one row per ball. Unique innings_id limits summaries to one per innings with three required highlights. Sources distinguish GENERATED, CACHED_AI and FALLBACK.

## Continuous simulation

V4 adds matches.next_delivery_at, innings.free_hit and innings.deliveries_in_over. The Spring scheduler polls every 100 ms after its previous check. The transactional service locks the match, then reads PostgreSQL clock_timestamp() and compares it with the persisted deadline. If due it processes one delivery, setting the next deadline from the database time plus the configured interval. A second instance sees that deadline after obtaining the lock. Missed intervals do not produce a catch-up burst. Manual ADMIN advances share the write path and move the deadline forward.

The first due tick starts or resumes the fixture. Team A bats first. The pure scoring engine receives lineup positions, counters, a possible target and one outcome. It rotates only on odd completed runs, then swaps ends after six legal balls. Automatic penalties never change ends. Each innings ends at 120 legal balls, ten wickets or a successful chase. The first innings opens the chase immediately with target = score + 1. A completed match retains its winner and margin or tie until the next due tick starts the following session. Both innings and the global cursor survive restarts.

The simulator uses weighted independent trials. The ordinary distribution is 25% dots, 35% singles, 10% doubles, 1% triples, 13% fours, 6% sixes, 5% bowled, 3% wides and 2% no-balls. A no-ball grants a free hit through the next legal delivery. On a free hit the bowled outcome becomes a dot. Wides and no-balls are single penalty runs in generated play. No run-outs, byes, fielding model, toss, Super Over or other dismissal types are simulated. Eligible bowlers and all-rounders rotate in fixed batting order, at least five per side. With stable seeded lineups this prevents consecutive overs and limits each bowler to four overs. There is no lineup editing during play.

ScorecardService uses read-only PostgreSQL REPEATABLE READ transactions for consistent lastSeq and state. Batting and bowling figures are derived from persisted deliveries in the current session. Batters face all deliveries except wides. Bowlers concede off-bat runs plus wides and no-balls. Required rate uses runs needed times six divided by balls remaining while chasing. Entity graphs fetch participants and innings/session data with the balls. Replay returns every row after the cursor, which means a zero cursor can require substantial memory for long histories.

### Committed events and Phase 5

SimulationService snapshots immutable BallCommittedEvent data before leaving the write transaction. A Spring transaction synchronization publishes it only in afterCommit, followed when applicable by OverCompletedEvent, InningsCompletedEvent and MatchCompletedEvent. Rollback emits nothing. The controller and replay mapper use the identical ball record. The Spring BallBroadcastListener consumes the resulting payload, serializes it once with the application's Jackson mapper and offers the shared text to a snapshot of the match's subscribers. Network writes never run on the publisher or simulator thread. A separate listener can route a future event type to the same match group. Only balls currently have ordered delivery semantics.

### Ordered handover

1. Validate the public upgrade and reject a cursor above the committed match.last_seq. This check is separate from the replay cutoff.
2. Register the connection in its match group before its writer queries a fresh high-water mark. Every subsequent local commit can enter that connection's sorted mailbox. A commit before registration is included in the new cutoff.
3. Query PostgreSQL for seq greater than the writer cursor and at most the cutoff, ordered ascending in keyset pages of 128. Each page is mapped inside a separate short read transaction. No transaction spans a send.
4. One writer sends only cursor + 1 and advances its cursor after a successful write. Under the mailbox lock it removes entries through that cursor. Duplicate queued events share a key, and old events are ignored.
5. Drain the earliest queued entry. If a later event arrived first, fill the intervening range from committed database pages. Missing rows or read failures close the stream. No sequence number is skipped.
6. The empty-mailbox check and wait share the producer lock. This is the atomic transition to live waiting. There is no second sender and no separate subscription switch. The same gap recovery continues for live events.

### Backpressure and lifecycle

Each admitted socket has one dedicated writer on a bounded executor with direct handoff, at most 128 concurrent writers per JVM and no queued connection tasks. A full executor rejects the new connection. This favors predictable isolation at the competition target of 50 spectators at the cost of a platform thread per active socket. Each mailbox holds at most 256 distinct pending balls in addition to a single replay page. A blocked send holds no mailbox or group lock. Embedded Tomcat's blocking send timeout is 3 seconds, with an elapsed-time check as well. Overflow, an unrecoverable gap or a failed write closes the session so the client can resume from its last applied sequence.

A protocol ping is scheduled by the writer every 20 seconds. A missing pong by the next check ends the session. Disconnect, transport failure, application shutdown and the writer's finally path remove registrations. No authentication material is needed for this feed.

### Deployment boundary

Broadcasts are local to one Spring process. A second instance can commit a ball without notifying this instance. A later local ball triggers database gap recovery, but timely cross-instance delivery requires a future shared event source. Redis Pub/Sub can relay immutable committed events into the listener's match routing with the same duplicate checks. PostgreSQL remains the durable recovery source. The wire schema and cursor do not depend on Redis.

## Planned modules

- Future feature controllers will exchange DTOs and delegate business rules and transaction boundaries to services. Repositories will handle persistence.
- Prediction services will settle overs. Chat services will moderate and rate-limit submissions.
- Native WebSocket JSON delivers balls. Chat is pending. Redis Pub/Sub will relay events across instances. PostgreSQL remains authoritative because Pub/Sub cannot replay missed events.
- AI commentary and summaries will run asynchronously after score updates. Ground Q&A in stored match facts and acknowledge missing evidence. Provider errors must never delay scoring.
- The React client will add live views, offline support, notifications and voice input in later phases.

## Trade-offs

A single deployment simplifies transactions and local development while coupling module releases. Feature packages keep ownership clear. Flyway and Hibernate validation make schema changes explicit and require a configured database at startup. Focused MVC tests keep the health contract testable independently but leave database startup to integration testing. Asynchronous AI can arrive late, so future outputs should reference the relevant match and sequence.

See [API contracts](AGENTS.md) and [phase tracking](TASKS.md).
