# Architecture

## Production architecture

The [live deployment](https://krikbuzz-live-indra.malaysiawest.cloudapp.azure.com) runs a modular monolith. Caddy serves the React build and proxies requests to one Spring Boot process. PostgreSQL holds the authoritative match timeline. The developer's [production measurements](tests/README.md#production-evidence) cover 50 clients.

```mermaid
flowchart LR
  Fans[React browser] -->|HTTPS and WSS| Edge
  subgraph Azure[Azure VM]
    Edge[Caddy and static files] -->|REST and native WebSocket| App[Spring Boot]
    App -->|Private network| DB[(PostgreSQL 18)]
  end
  App -->|Controlled inference| AI[Groq and Gemini]
  App -->|Optional encrypted Web Push| Push[Browser push service]
  Push --> Worker[Browser service worker]
  Fans --> Local[(IndexedDB snapshot)]
```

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
| Public | GET /api/matches/*/leaderboard |
| Authenticated | GET /api/auth/me and all otherwise unmatched routes |
| Authenticated | POST /api/matches/*/predictions, GET /api/matches/*/predictions/me |
| Public | GET /api/matches/*/chat |
| Authenticated | POST /api/matches/*/chat |
| Authenticated | POST /api/matches/*/ask |
| Public | GET /api/matches/*/commentary, GET /api/matches/*/innings/*/summary |
| ADMIN | GET /api/ai/diagnostics |
| ADMIN | POST /api/matches/*/simulate |

Security is stateless. No form login, HTTP Basic or cookie session supplies authentication. CSRF protection is disabled for this explicit bearer-header flow. Revisit that decision if browser-managed authentication is introduced. Explicit CORS origins allow GET, POST and preflight with Authorization and Content-Type headers. Credentialed CORS is disabled. Filter and MVC failures use a numeric status and a safe message without exception details.

## Implemented PostgreSQL model

Flyway V1 creates core tables, V2 adds engagement and V3 creates a fixed demonstration lineup of 11 players per team and one T20 fixture. These are illustrative lineups. New schema changes require new migrations. All timestamps use TIMESTAMPTZ and map to Instant. Core history uses numeric identities and a string match ID. V4 persists simulator progress, V5 tracks void predictions, V6 records daily AI usage by UTC day, provider and pool, and V7 adds match opt-ins. Removing a device cascades to its opt-ins.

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
  push_subscriptions ||--o{ push_match_opt_ins : enables
  matches ||--o{ push_match_opt_ins : scopes
```

### Match lifetime and replay

`matches.id` is a persistent string. The seeded `demo` row starts with 20 overs, simulation enabled and last_seq zero. Each game adds a numbered match_sessions row, leaving the match and sequence intact. A partial unique index permits one RUNNING session per match. Each session has unique innings numbers 1 and 2. Composite foreign keys carry match_id through sessions, innings and deliveries, preventing cross-match references. The extra unique pairs (match_id, id) support those keys.

For each delivery, open one transaction and call MatchRepository.findByIdForUpdate to obtain a pessimistic write lock. Increment the locked last_seq, insert the ball with that sequence and update the innings and match in the same transaction. Publish only after commit. Never allocate with MAX(seq) + 1. Match and Innings also carry optimistic versions. The simulator must verify participant membership, batting order and continuity against preceding state. next_batter is one-based with 12 meaning the lineup is exhausted.

Overs start at **1** in both balls and predictions. delivery_number starts at 1 each over and increments for every physical delivery. A wide or no-ball adds extras and leaves the cumulative legal_ball_count_after unchanged. Byes and leg byes count as legal. The over is floor(legal balls before delivery / 6) + 1. Each row records both batters, bowler, runs, extras, dismissal, resulting score and wickets. The unique (match_id, seq) index serves ascending replay after a cursor. The unique (innings_id, over_number, delivery_number) index serves ordered innings history.

### Engagement and lookups

- A unique lower(email) index matches the repository lookup. Accounts store only BCrypt hashes. Subscription endpoints are unique. Keep endpoint, p256dh, auth and password hashes out of DTOs and logs.
- One prediction per (user_id, innings_id, over_number) is enforced by its unique index. Buckets are exactly 0-5, 6-10 and 11+. Unscored points and scored_at are both NULL. Settled points are 0, 3 or 10. Partial indexes cover pending predictions by innings and over, and scored rows by innings and user including points. Sum predictions for standings. There is no leaderboard table.
- Store only approved chat messages of 1–500 characters. Moderation runs before insertion. Recent history uses match_id then descending created_at and id to break ties.
- Unique ball_id limits commentary to one row per ball. Unique innings_id limits summaries to one per innings with three required highlights. Sources distinguish GENERATED, CACHED_AI and FALLBACK.

## Wicket Web Push

The public VAPID key route requires no login. Only authenticated FAN and ADMIN identities can register or remove their own devices. V2 keeps each endpoint unique. V7 links that existing row to each explicitly chosen match. Legacy devices start without consent. PostgreSQL serializes ownership changes with the endpoint uniqueness constraint and row locks. Removing the last opt-in prunes the device. Repeating a subscription preserves its cursor.

SimulationService publishes BallCommittedEvent after commit. A wicket queues a reference on a dedicated dispatcher (32 waiting) with four isolated delivery workers (256 waiting). Saturated queues drop work without blocking publishers. The dispatcher reloads the dismissal via balls.dismissed_player_id and the innings batting team, reads the post-ball score and legal count, and scans device IDs in pages of 64. Neither replay nor historical reads publish events.

Each opt-in starts at the match's current sequence. A conditional update advances its high-water mark before any network call. Duplicate and older sequences are suppressed across restarts. Workers recheck live membership on each attempt. No database transaction spans provider I/O. The design favors fresh alerts. Overload, a crash after claiming, or a newer alert overtaking a pending one can lose an alert. In-flight requests cannot be recalled. An uncertain network outcome can produce duplicate provider delivery on retry. The stable notification tag supports browser coalescing.

The web-push library prepares VAPID and aes128gcm with Bouncy Castle and jose4j. Apache HttpClient 5 uses exact service URLs, a connection-time DNS resolver that rejects nonpublic addresses, default TLS hostname verification, four-second connection and response timeouts, no redirects, cookies or automatic retries. The remaining TTL is bounded by 60 seconds from delivery creation. I/O failures, 408, 429 and 5xx get at most one delayed retry. Only 404 and 410 remove the matching device and its opt-ins, conditional on unchanged keys. Other failures retain subscriptions. Never enable request body, wire, header or SQL bind tracing for this traffic.

## Continuous simulation

V4 adds matches.next_delivery_at, innings.free_hit and innings.deliveries_in_over. The Spring scheduler polls every 100 ms after its previous check. The transactional service locks the match, then reads PostgreSQL clock_timestamp() and compares it with the persisted deadline. If due it processes one delivery, setting the next deadline from the database time plus the configured interval. A second instance sees that deadline after obtaining the lock. Missed intervals do not produce a catch-up burst. Manual ADMIN advances share the write path and move the deadline forward.

On a fresh automatic installation the scheduler opens the demo session one delivery interval before its first ball. A running session resumes without resetting its deadline. Manual simulation opens a session with its first ball if none exists. Team A bats first. The pure scoring engine receives lineup positions, counters, a possible target and one outcome. It rotates only on odd completed runs, then swaps ends after six legal balls. Automatic penalties never change ends. Each innings ends at 120 legal balls, ten wickets or a successful chase. The first innings opens the chase immediately with target = score + 1. A completed match retains its winner and margin or tie until the next due tick starts the following session. Both innings and the global cursor survive restarts.

The simulator uses weighted independent trials. The ordinary distribution is 25% dots, 35% singles, 10% doubles, 1% triples, 13% fours, 6% sixes, 5% bowled, 3% wides and 2% no-balls. A no-ball grants a free hit through the next legal delivery. On a free hit the bowled outcome becomes a dot. Wides and no-balls are single penalty runs in generated play. No run-outs, byes, fielding model, toss, Super Over or other dismissal types are simulated. Eligible bowlers and all-rounders rotate in fixed batting order, at least five per side. With stable seeded lineups this prevents consecutive overs and limits each bowler to four overs. There is no lineup editing during play.

ScorecardService uses read-only PostgreSQL REPEATABLE READ transactions for consistent lastSeq and state. Batting and bowling figures are derived from persisted deliveries in the current session. Batters face all deliveries except wides. Bowlers concede off-bat runs plus wides and no-balls. Required rate uses runs needed times six divided by balls remaining while chasing. Entity graphs fetch participants and innings/session data with the balls. Replay returns every row after the cursor, which means a zero cursor can require substantial memory for long histories.

### Committed events

```mermaid
sequenceDiagram
    participant Timer as Scheduler or ADMIN
    participant Sim as SimulationService
    participant DB as PostgreSQL
    participant Hub as Match listeners
    participant WS as Socket writer
    Timer->>Sim: Advance demo
    Sim->>DB: Lock match and read current session
    Sim->>Sim: Check deadline for automatic play and score delivery
    Sim->>DB: Save next sequence, ball, innings and settlement
    DB-->>Sim: Commit
    Sim->>Hub: Publish committed events
    Hub->>WS: Enqueue ball by sequence
    WS-->>WS: Send next contiguous ball to browser
    Note over Sim,Hub: Rollback publishes nothing
```


SimulationService snapshots immutable BallCommittedEvent data before leaving the write transaction. A Spring transaction synchronization publishes it only in afterCommit, followed when applicable by OverCompletedEvent, InningsCompletedEvent and MatchCompletedEvent. Rollback emits nothing. The controller and replay mapper use the identical ball record. The Spring BallBroadcastListener consumes the resulting payload, serializes it once with the application's Jackson mapper and offers the shared text to a snapshot of the match's subscribers. Network writes never run on the publisher or simulator thread. A separate listener routes leaderboard snapshots to the same match group. Only balls currently have ordered delivery semantics.

### Ordered handover

```mermaid
sequenceDiagram
    participant UI as Browser
    participant Hub as Socket handler
    participant DB as PostgreSQL
    UI->>Hub: Reconnect with last applied sequence
    Hub->>DB: Validate cursor
    Hub->>Hub: Register socket and buffer commits
    Hub->>DB: Read fresh high-water mark
    DB-->>Hub: Ordered pages through cutoff
    Hub-->>UI: Replay contiguous missing balls
    Hub->>Hub: Discard overlapping buffered entries
    opt Gap before next buffered ball
        Hub->>DB: Read missing range
        DB-->>Hub: Ordered gap rows
    end
    Hub-->>UI: Drain in order and continue live
```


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

## Prediction settlement

```mermaid
flowchart TD
  Pick[JWT prediction] --> Lock[Lock match row]
  Tick[Delivery transaction] --> Lock
  Lock --> Check{Eligible pick for current session?}
  Check -->|Yes| Save[Insert unique user and innings and over]
  Check -->|No| Reject[Reject stale or closed pick]
  Lock --> Ball[Persist scored delivery]
  Ball --> Boundary{Over or innings finished?}
  Boundary -->|Yes| Sum[Sum runs including extras]
  Sum --> Award[Settle pending picks and void unplayed overs at innings end]
  Award --> Commit[Commit delivery transaction]
  Boundary -->|No| Commit
  Commit --> Board[Publish changed standings after commit]
```

The pick and delivery paths acquire the same lock in separate transactions. Only the submission checks eligibility. Only the simulator writes a ball.

PredictionService.submit locks the same persistent match row as SimulationService.advance using SELECT FOR UPDATE. After acquiring the lock it reads the latest session and active innings. A supplied sessionId must match. The authenticated JWT subject supplies the user. The database uniqueness constraint on user_id, innings_id and over_number provides the final duplicate guard, including concurrent requests.

Use integer division to compute the current one-based over as legalBalls / 6 + 1. Advance to the following number when deliveries_in_over is positive or the legal count is mid-over. The physical counter increments even on a wide or no-ball and resets on completion. Over 1 is available while the innings exists with zero deliveries. After over 11 completes, over 12 is available until its first physical delivery. Once the last configured over starts there is no eligible target. Reads use REPEATABLE READ snapshots. Submission always rechecks eligibility under the write lock.

On an over or innings boundary the simulator includes settlement in the delivery transaction. It sums balls.total_runs for the closing innings and over, including every extra. This value is per-delivery, unlike balls.score_after. Explicit bucket ranks are 0, 1 and 2. Points follow the absolute difference between the predicted and actual ranks.

| Pick / actual | 0-5 | 6-10 | 11+ |
| --- | ---: | ---: | ---: |
| 0-5 | 10 | 3 | 0 |
| 6-10 | 3 | 10 | 3 |
| 11+ | 0 | 3 | 10 |

One conditional SQL update writes points_earned and scored_at together, including zero points. V5 adds voided_at for predictions beyond a final over. Both updates require null points and null voided_at, so repeating settlement cannot score a row twice. A partial closing over counts its actual runs even if the chase ended on an extra. Unstarted later overs become VOID with null points. A crash before commit rolls back delivery, counters and results together. The existing over and innings events remain notifications, never a second scoring path.

The public leaderboard aggregates settled rows for both innings of the latest match session. It sorts by points descending, correct predictions descending and user ID ascending. Session rollover switches scope without deleting records. The personal query returns all picks in that session with results computed from deliveries for scored overs. No leaderboard table, cached point totals or per-client aggregate queries are used.

### Live standings

When settlement changes rows, the transaction calculates a single ordered snapshot. The first ball of a session resets the displayed standings. Both use the existing after-commit publication path. The listener serializes the snapshot once and hands it to the same match subscribers. Each connection reserves one replaceable standings slot separate from its bounded ball mailbox. The writer prioritizes balls and waits for the associated ball cursor before sending a snapshot. An internal sequence barrier rejects obsolete snapshots. Leaderboard frames have no seq and never advance last_seq. On reconnect, refresh the board over HTTP because ball replay carries no standings. Events remain process-local.

## Fan chat

Security authenticates writes. ChatRateLimiter admits attempts before body parsing and provider work. The local implementation synchronizes a linked map keyed by JWT user ID and match ID. Each deque holds at most five admitted timestamps in (now − 10 seconds, now]. At capacity the oldest timestamp gives the next admission time, rounded up to seconds. Rejection leaves the window unchanged. Each admission moves its key to the tail. Each lookup removes fully expired keys from the head and prunes the selected window. With 50,000 active keys, new keys receive 429 until a slot expires. Idle entries are reclaimed on the next lookup. The clock is injectable. Restarts clear limits and each JVM counts independently. A shared atomic limiter would be required across replicas.

The service rejects invalid input and checks match existence before AI. A small normalized phrase check blocks explicit abuse, threats and common instruction overrides. It never grants approval. The model receives a separate policy and a JSON object containing only text. Providers may process even rejected content. Avoid personal data in messages and keep HTTP body, header and SQL bind tracing off. Approved text, author ID and display name are public and retained in PostgreSQL. No retention job exists.

The policy permits normal cricket conversation, disagreement, rivalry and performance criticism across English, Tamil and Tanglish. It blocks targeted abuse, harassment, hateful attacks, threats, sexual harassment, severe insults and instruction manipulation. Both providers use JSON mode. Only ALLOW with SAFE or BLOCK with a recognized violation is valid. Duplicate fields, extra fields, mismatches, incomplete generations and trailing data fail validation. A valid block ends processing. Classification is probabilistic and can miss abuse or reject legitimate discussion.

Spring RestClient sends at most one request per configured provider, Groq then Gemini. A missing key skips that provider. Invalid decisions, timeouts and request failures allow fallback. A dedicated pool admits eight simultaneous calls without queueing. Each has a network timeout and a caller deadline. With two providers the caller waits up to roughly twice AI_TIMEOUT_MS. Saturation, disabled AI or no valid decision fails closed with 503. No simulator, socket writer or database transaction waits on AI.

A short transaction resolves the author, inserts into V2 chat_messages and registers the immutable result for an AFTER_COMMIT listener. On rollback no frame is sent. Each match subscriber has a separate 256-frame FIFO behind pending balls and eligible standings. Overflow closes a slow socket for recovery. Concurrent commits can notify in different orders. History uses chat_recent and the stable ID tie-breaker. Clients merge POST, WebSocket and history by ID. Chat survives session rollover, has no delivery sequence and uses REST for recovery after disconnect or process failure.

## Grounded match coverage

```mermaid
flowchart LR
  Q[Question] --> Scope{Supported scope and intent?}
  Scope -->|No| Refuse[Grounded refusal]
  Scope -->|Yes| Facts[Read scorecard and persisted facts]
  Facts --> Answer[Render factual answer]
  Ball[Committed ball] --> Worker[Coverage worker]
  Worker --> Cache{Validated pattern?}
  Cache -->|Hit| Bind[Bind fresh names]
  Cache -->|Miss| Budget[Check provider budgets]
  Recap[Completed innings facts] --> Budget
  Budget -->|Allowed| Provider[Constrained provider selection]
  Provider --> Validate{Valid output?}
  Validate -->|Yes| Bind
  Validate -->|No| Local[Deterministic fallback]
  Budget -->|Unavailable| Local
  Bind --> Store[Persist coverage and notify]
  Local --> Store
```

Question classification can use a provider for narrow paraphrases. Only the server computes statistics. The summary path selects three validated highlights and does not use the delivery cache.

### Asynchronous generation and recovery

SimulationService publishes BallCommittedEvent and InningsCompletedEvent after the scoring transaction commits. Listeners only offer to queues holding 256 deliveries and 16 innings completions. A dedicated single consumer prioritizes completed innings and drains up to four available deliveries per live batch. No delay is introduced to fill a batch. PostgreSQL reads finish before the worker waits on an AI provider. It persists validated results in a separate short transaction and publishes a socket update after that transaction returns. The scheduler, score publisher and socket writers never perform inference.

Each delivery is reloaded by match and sequence. A previous no-ball in the same innings establishes a free hit through intervening wides. The server builds a small set of safe phrases for each outcome, keyed by the database ball ID. The worker checks its 64-entry pattern cache first and asks the provider to select a line for one representative ID per distinct live cache miss in a JSON object. Exact phrase membership, key count, duplicate detection and trailing-token checks prevent invented statistics and misattributed names. Names are inserted locally. GENERATED represents constrained model selection. Other deliveries with the same runs, extras type and count, wicket and free-hit state reuse the validated pattern as CACHED_AI with fresh names. Deterministic fallbacks never populate the cache. A deterministic first choice gives FALLBACK. The model has no ability to describe shot direction or other unrecorded details.

The same worker uses the completed innings and its own session, including after rollover. The provider chooses one verified score sentence and three distinct highlights from the top batter, leading wicket taker, boundaries, extras and best complete over. Any invalid selection discards the provider response. A deterministic recap still has exactly three highlights. Ties for runs use the first batter in scorecard order. Bowler ties prefer fewer conceded runs, then scorecard order.

Before requesting generation the worker skips already persisted rows. PostgreSQL unique constraints enforce one record per ball and innings. On startup and periodically it scans for up to 32 missing lines and four missing summaries at a time. It waits one second between full repair batches and normally checks every 30 seconds. A 30-second grace period after startup protects new live events from a race with repair. Repair uses no provider quota. Overflow or interrupted work is recoverable this way. Historical repairs are available over REST. The repair queries bound returned data but scanning a long history can still be costly.

A separate 256-entry mailbox per connection drops the oldest pending coverage update on overflow. The single writer prioritizes balls, eligible standings and chat and waits until the associated sequence has been delivered. Commentary and innings_summary frames carry no seq. On reconnect retrieve annotations from REST and merge by stable keys. Delivery order between annotations is independent of score replay.

### Grounded questions

An authenticated question reads the latest scorecard, player roster and session deliveries in one PostgreSQL REPEATABLE READ snapshot. The transaction closes before classification. A vocabulary check rejects unknown terms, dates, ambiguous player aliases, unrecorded statistics and prompt overrides. A full player name takes precedence over a unique first or last name. Explicit innings references restrict scope. The default is the latest innings. English rules and a small set of Tanglish phrases identify common intents. For selected paraphrases such as match situation or batting pair, a model can classify a normalized question within a restricted set or refuse. Unavailable or malformed model output falls back to local intent resolution.

Only Java code reads the snapshot, filters by innings and participant ID, computes aggregates and renders answers. The model supplies no arithmetic, query text or final answer text. Last six counts physical deliveries. Completed overs require six legal balls and include extras. Recent wickets returns up to three dismissals. Run rates use scorecard values rounded to two decimals. A missing fact or unsupported request produces a refusal or availability message. The grammar handles one question at a time and may decline unfamiliar phrasing. No chat, account, JWT or provider data is included in a fact query. Questions are not persisted. A supported paraphrase can be sent to the configured providers, so avoid private details and disable HTTP tracing.

### Request budgets

Groq and Gemini each have a synchronized rolling 60-second ledger of attempts. Caps range from zero to 100,000. Zero skips a provider. The background threshold is half the cap rounded down. At caps of four or more the last background slot is reserved for an innings recap. Ask may use the cap less one quarter rounded down. Chat may use the full cap. All thresholds use the same provider total, so interactive traffic can preempt background requests. Separate direct-handoff pools bound chat, question and background calls to 8, 4 and 2 by default, configurable from 1 to 32. The coverage consumer normally issues one batch at a time.

HTTP 429 starts a provider-wide cooldown using Retry-After seconds or an HTTP date, with a one-second minimum and 60-second default. Each provider is tried at most once per request. Provider failures never expose response bodies. An ADMIN can inspect aggregate counts at GET /api/ai/diagnostics. Minute windows, diagnostic counters, caches and cooldowns are local to the process and reset on restart. V6 stores per-provider, per-pool counts by UTC date. An atomic conditional upsert reserves an attempt on a provider worker before network I/O. No database transaction spans inference. Failed attempts count. Daily caps default to 80 for Groq and 20 for Gemini, with minute caps of 8 and 4. A quarter rounded down is shared by commentary and summaries, a quarter goes to questions (at least one for caps of two or more) and chat receives the balance. These separate pools prevent borrowing. Within the shared pool, commentary stops before the final quarter (rounded down, minimum one reserved attempt). At defaults this leaves the last 5 of 20 Groq slots and 1 of 5 Gemini slots for summaries only. Earlier summaries also count against shared usage. After two shared attempts, a per-provider process timer spaces commentary attempts by 15 minutes. Restarts clear pacing but retain the UTC totals. Chat, questions and recaps bypass this timer. Zero disables the provider. No counter contains prompt text or keys. Provider token limits, reset times, usage outside this database and costs can differ. No billing account is provisioned.

## Single-VM operations

The [deployment guide](docs/DEPLOYMENT.md) targets one x64 Ubuntu VM. The Caddy image contains only the static web build and its proxy configuration. It terminates TLS and passes REST and native WebSocket traffic unchanged over the web bridge. Only the backend also joins the internal data network hosting PostgreSQL and the optional unused Redis profile. The application role can manage schema objects for Flyway without cluster administrator privileges. Named volumes hold PostgreSQL 18 data and Caddy state. The persisted demo deadline, session and sequence survive backend recreation. Updates may briefly interrupt service. One VM remains a single point of failure.

## Browser state and recovery

React and Zustand coordinate the live centre, scorecard, standings and question views. Vite generates the service worker during a production build. A versioned allowlist caches the shell and assets, excluding API calls, sockets, authenticated requests and cross-origin traffic. IndexedDB stores up to five scorecard records including match, session, cursor and save time. Older snapshots cannot replace newer ones. On offline reload, the saved scorecard is marked stale. Reconnection refreshes authoritative state and resumes the feed. Voice Ask uses browser speech recognition for question input. The same authenticated question API handles typed and spoken requests. The worker handles incoming wicket pushes and notification clicks. External delivery and real microphone input still require device verification.

## Scaling to 100000 fans

**Design target only.** The current 128-writer ceiling and process-local broadcast groups limit one JVM. The production test measured 50 clients. One VM is a failure domain.

1. Serve static assets through a CDN. Route WSS upgrades through a load balancer to horizontally scaled gateways with event-driven writers, bounded per-client queues and slow-client disconnects.
2. Keep one active producer per fixture, fencing ownership with database locks. Publish committed events through a transactional outbox and a future Redis Pub/Sub channel per match. Redis fan-out is not implemented. Gateways deduplicate by match and sequence.
3. Recover missed messages from durable PostgreSQL history. Cache recent immutable pages and snapshots, monitor replica lag and stagger reconnects with jitter. Enforce shared limits and isolate AI and push workers from fan-out.
4. Benchmark gateway memory, bandwidth, tail latency, hot matches, reconnect storms and node loss before assigning capacity. At one delivery per 2.5 seconds, 100,000 connected fans imply about 40,000 ball deliveries per second on average, with bursts of 100,000 per ball before other event types.

See [API contracts](docs/API.md) and [delivery status](TASKS.md).
