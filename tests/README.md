# Running the verification suite

## Production evidence

The developer ran these checks on **December 27, 2026** against [Krikbuzz Live on Azure](https://krikbuzz-live-indra.malaysiawest.cloudapp.azure.com). The developer corrected client clock synchronization before the successful latency measurement. These are measurements from one run, not a service guarantee.

### WebSocket load and reconnect

| Metric | Observed |
| --- | ---: |
| Concurrent clients | 50 |
| Inclusive sequences | 754-773 |
| Expected / received | 1,000 / 1,000 |
| Missing / duplicate / out of order | 0 / 0 / 0 |
| Unexpected disconnects / REST mismatches | 0 / 0 |
| Average / median | 72.913 ms / 70 ms |
| P95 / P99 / maximum | 106 ms / 113 ms / 120 ms |
| Over one second | 0 |

The reconnect run started at cursor 792, disconnected after 795, recovered 796-798 and continued through 801. All nine payloads matched REST (9/9).

### Manual production smoke checks

The developer reported these hands-on observations separately from the automated suites.

- HTTPS health responded, public access worked in incognito and the guest scoreboard updated live.
- Signup, FAN login and ADMIN login worked.
- Predictions were submitted and settled. Two correct predictions earned 20 points. The next match started with a fresh leaderboard.
- Two users exchanged persistent chat messages. Moderation rejection and rate limiting were observed.
- Match questions returned grounded answers and unsupported questions were refused. Commentary updated and provider diagnostics showed activity. This does not establish the source of each response.
- The client recovered after a network interruption.

## Local results and frontend commands

The latest local backend run passed 99 tests (66 default and 33 PostgreSQL integration tests). All 51 frontend tests passed across 11 suites. Offline PWA reload and recovery passed separately in local browser checks. Voice microphone input and external push delivery are still pending.

From the repository root with Node 22.19 and npm

```powershell
cd frontend
npm.cmd ci
node --experimental-strip-types --test tests/*.test.ts
npm.cmd run lint
npm.cmd run build
```

For offline verification serve the production build on HTTPS or localhost with the API and socket proxy available. Visit the scorecard online, wait for an active worker and saved snapshot, disconnect, reload and check the offline indication. Restore the network and compare the refreshed score with REST. The development server does not generate the worker.

## Backend

From the repository root in PowerShell with JDK 21 or 22 and Node.js 22.19 or newer, run the default Maven tests. These include the deterministic mailbox, slow writer, gap recovery, validation, authentication and scoring tests. No database is required for this command.

```powershell
cd backend
.\mvnw.cmd clean test
```

For opt-in integration suites, use local PostgreSQL with createdb and psql on PATH and a dedicated test role with CREATEDB. Use a fresh terminal from the repository root. Each suite below creates an isolated database. Credentials are prompted locally. Tests supply random JWT keys. These commands leave only their newly created test databases for inspection. Never point the integration tests at a working database.

```powershell
cd backend
$env:DB_USERNAME = Read-Host 'PostgreSQL test role'
$env:DB_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host 'PostgreSQL test password' -AsSecureString)).Password
foreach ($suite in @('DatabaseIT,AuthIT', 'SimulationIT', 'LiveSimulatorIT', 'WebSocketIT', 'PredictionIT', 'LivePredictionIT', 'ChatIT', 'PushIT', 'CoverageIT', 'WebSocketLoadIT')) {
    $db = 'krikbuzz_test_' + [guid]::NewGuid().ToString('N')
    createdb -h localhost -p 5432 -U $env:DB_USERNAME -W $db
    if ($LASTEXITCODE) { throw 'Could not create isolated database' }
    $env:DB_URL = "jdbc:postgresql://localhost:5432/$db"
    .\mvnw.cmd "-Dtest=$suite" test
    if ($LASTEXITCODE) { throw "Failed suite $suite" }
    if ($suite -eq 'DatabaseIT,AuthIT') {
        psql -X -h localhost -p 5432 -U $env:DB_USERNAME -W -d $db -v ON_ERROR_STOP=1 -f ..\tests\constraints.sql
        if ($LASTEXITCODE) { throw 'Rollback checks failed' }
    }
}
```

LivePredictionIT runs a scheduled over with controlled outcomes. It registers three FANs, captures HTTP receipts, checks the committed balls and compares the live leaderboard frame with REST and personal results. LiveSimulatorIT enables automatic scheduling and verifies restart. WebSocketIT drives the transactional service on demand. PredictionIT uses a test-only delivery generator to force illegal deliveries, ties, lock races, partial overs, a restart and rollover. WebSocketLoadIT runs the real simulator, submits an isolated prediction and launches load and reconnect checks on an ephemeral local port. Allow several minutes for the full suite. Database and rollback tests run locally only.

## Historical local checks

The following phase records describe earlier local environments and mock providers. For current production evidence see the measurements above.

## Phase 8 verification

Run the default Maven tests and the fresh database loop above. The loopback simulator harness sets both production RPM budgets to zero. Explicit test routers use controlled responses and local budgets.

- CommentaryGeneratorTest checks every simulated delivery type, validated batches, player substitution, cached patterns, malformed output and deterministic fallback.
- AiBudgetTest and AiProviderTest exercise 429 cooldown, quota reservations, delayed calls, transport errors and provider fallback. QuestionIntentResolverTest covers all supported intent categories and refusals.
- CoverageIT uses scripted deliveries, actual signup and HTTP, PostgreSQL, a real socket and mock inference. It checks no-ball and wide handling, same-session calculations, duplicates, generated and rejected summaries, historical isolation, rollover and restart. The restart case removes two generated fixtures only from the disposable database and checks restoration without inference.
- WebSocketLoadIT supplies a three-second commentary provider, real scheduling and 50 sockets. The Node harness runs with --predict --chat --coverage. It compares every measured annotation with REST by sequence and session, checks the corresponding ball arrived first and verifies that standings and chat continue. These options write fixtures and are intended only for this local test.
- A live smoke test was unavailable because neither runtime key was set. To verify separately, configure a single provider with a small RPM cap on a disposable server. Observe a new GENERATED line, ask "Match situation?" while signed in, and compare the ADMIN successful counter before and after each request. Check a completed recap against the historical scorecard. Repeat with the other provider separately. Avoid recording prompts or keys. Live calls may incur charges.

### Phase 8 local measurements

On one backend with an isolated PostgreSQL cluster and a three-second mock commentary provider, 50 clients observed sequences 2–21. Each of 1,000 ball payloads and 1,000 commentary frames matched REST. All 500 chat frames and all 50 standings snapshots matched. There were zero missing, duplicate, out-of-order or late balls, unexpected disconnects or client errors. The follow-up reconnect resumed at 24, replayed 25–27 and stayed live through 30. All nine ball payloads matched REST.

| Measurement | Value |
| --- | ---: |
| Minimum / mean ball latency | 12 / 47.972 ms |
| p50 / p95 / p99 | 41 / 123 / 128 ms |
| Maximum | 131 ms |
| GENERATED with a test provider | 9 of 20 |
| CACHED_AI from validated mock patterns | 4 of 20 |
| FALLBACK | 7 of 20 |

The source mix varies with delivery outcomes and quota usage. These figures measure one local run. Run Maven suites sequentially in a checkout to avoid recompiling classes under a live test JVM.

## Phase 7 verification

- **Database-independent** — AiProviderTest uses Spring mock HTTP responses for Groq success and quota fallback to Gemini. A blocked test double exercises the caller deadline. ChatModerationTest checks invalid output, injection, local blocking and outages. SlidingWindowLimiterTest uses a controlled clock and 100 concurrent requests.
- **PostgreSQL** — ChatIT starts the real app with a test provider router, signs up fans, checks authentication, Unicode, validation, 422, 429, 503, persistence, ordered pages and a native WebSocket. Use the fresh database loop above.
- **WebSocket** — WebSocketLoadIT supplies a test provider and runs the local Node harness with --predict --chat. This mode writes test accounts, predictions and ten chat posts. Use only on an isolated test server. The default standalone harness remains read-only. The Phase 7 run observed 500/500 chat deliveries, 50/50 leaderboard matches and 1,000/1,000 ordered balls at sequences 2–21. Mean latency was 72.068 ms, p95 275 ms and maximum 302 ms. No disconnects, errors, duplicates, missing balls or REST mismatches occurred. Reconnect resumed at 24, replayed through 27 and continued through 30. All nine frames matched REST.
- **Real providers** — No runtime keys were present. No live provider calls were made. For a live smoke check, configure one provider at a time, restart the backend against a disposable database, sign up and follow the README chat example. Check that benign discussion returns 201, appears in GET and arrives over /ws. Check rejection of a targeted insult outside the local phrase filter. Verify 422 with no row or frame. Use synthetic text and keep credentials and response bodies out of logs. Live inference can incur charges and classifications can vary.

## Live verification against a running URL

From the repository root, with a running demo simulator and Node.js native WebSocket support, run

```powershell
node tests/load/websocket.mjs http://localhost:8080
node tests/load/websocket.mjs http://localhost:8080 --reconnect
```

For deployment replace the base with the actual HTTPS origin. The script derives wss:// automatically. Run only against your own authorized environment.

```powershell
$origin = 'https://your-deployment.example'
node tests/load/websocket.mjs $origin
node tests/load/websocket.mjs $origin --reconnect
```

No frontend dependencies or access tokens are required. The load script reads lastSeq before opening the 50 sockets, then reads a fresh baseline after every socket has opened. It checks ordering from the original cursor, measures the next 20 live deliveries per client and compares each payload to REST replay. Missing, duplicate, out-of-order, mismatched or late messages, unexpected disconnects, negative latencies and timeouts fail the run. The reconnect mode receives three balls, disconnects, waits for at least three missed deliveries and checks catch-up plus three further deliveries against REST.

## Phase 6 verification

Use WebSocketLoadIT above for a repeatable prediction-enabled test. For a fresh disposable local backend with the simulator enabled, the equivalent Node command from the repository root is `node tests/load/websocket.mjs http://127.0.0.1:8080 --predict`. It creates a temporary FAN account in the test database, submits the next eligible pick, and compares the resulting leaderboard on every socket with REST. Do not use this mode on an existing user database. The ordinary load and reconnect commands remain read-only. They distinguish leaderboard snapshots from sequenced ball messages.

On one local backend, all 50 leaderboard snapshots matched REST. Measured ball sequences 2–21 produced 1,000 of 1,000 expected deliveries with zero gaps, duplicates, out-of-order arrivals, disconnects, errors, payload mismatches or latencies above 1,000 ms. Latency from the pre-insert timestamp to receipt was 13 ms minimum, 48.593 ms mean, 46 ms p50, 116 ms p95, 182 ms p99 and 201 ms maximum. The reconnect run matched nine balls through sequence 30 including replay of 25–27.

## Phase 5 measurements

Local isolated PostgreSQL 18.1, Spring Boot and Node.js 22.19 shared one Windows host clock. Latency is client Date.now() minus the UTC ball timestamp parsed at millisecond resolution. The server timestamps the ball before database insertion. This includes persistence and commit as well as WebSocket delivery. Percentiles use nearest rank. For a remote test synchronize clocks on both hosts first. Clock skew can invalidate one-way measurements.

| Metric | Observed |
| --- | ---: |
| Connected clients | 50 |
| Sequence window | 2–21 |
| Expected / received | 1,000 / 1,000 |
| Missing / duplicate / out of order | 0 / 0 / 0 |
| Unexpected disconnects / errors / REST mismatches | 0 / 0 / 0 |
| Minimum / mean | 7 ms / 37.059 ms |
| p50 / p95 / p99 | 27 ms / 117 ms / 121 ms |
| Maximum / over 1,000 ms | 122 ms / 0 |

A separate real reconnect started from cursor 21, disconnected after 24, replayed 25–27 and received 28–30 live. All nine payloads matched REST. A second integration run disconnected at 4, compared 253 messages through 257 against REST across innings and session boundaries, then verified live sequence 258. These older loopback results are separate from the production run above. Multi-instance performance remains unmeasured.

## Wicket Web Push verification

WebPushTest prepares real VAPID and aes128gcm requests using temporary keys without network access. DatabaseIT starts disabled. Run PushIT on a fresh isolated database using the loop above. Only the HTTP transport is replaced with a controlled provider. No browser endpoint is contacted. The test covers authenticated ownership, duplicates, invalid input, a rollback, ordinary balls, duplicate publication, replay, expiry, transient failure, redirects and opt-out. It holds the first provider request open while receiving three ordered WebSocket deliveries. Follow the real-device checklist in the [setup guide](../README.md#wicket-web-push) separately.

## Phase 10A verification

The local run passed 63 unit tests and 32 PostgreSQL integration tests, plus the SQL rollback checks. LiveSimulatorIT averaged 2,560.3 ms between deliveries at the unchanged 2,500 ms setting and resumed at sequence 21. With 50 clients, WebSocketLoadIT received 1,000 of 1,000 ball events, 500 chat deliveries and 50 matching leaderboards with no gaps, duplicates, ordering errors, unexpected closes or REST mismatches. The p95 was 120 ms. All nine reconnect deliveries matched REST. Its delayed mock provider run recorded 4 GENERATED, 15 CACHED_AI and 1 FALLBACK across 20 deliveries.

### Grounded HTTP answers

CoverageIT sent the following questions to the authenticated API after a controlled opening over.

| Questions | Answer |
| --- | --- |
| How many sixes have been hit? / Total sixes? / Number of sixes? / How many 6s? / Evlo six adichanga? | India hit 1 six. |
| How many fours have been hit? | India hit 1 four. |
| How many boundaries? | India hit 2 boundaries. |
| How many wickets have been taken? | 0 wickets fell. |
| How many runs have been scored? / What is the score right now? / India score enna? | India scored 12/0 in 1.0 overs. |
| Who has scored the most runs? | Rohit Sharma tops the scorecard with 10 off 7 balls. |
| Who is currently batting? | Yashasvi Jaiswal is on strike with Rohit Sharma. |
| How many balls are remaining? | 114 legal balls remaining. |
| Who is the leading wicket taker? | No wickets fell. |
| How many sixes has Rohit Sharma hit? | Rohit Sharma hit 1 six. |

At 0/0, the same API returned zero sixes, fours, boundaries, wickets and Rohit Sharma sixes. During Australia's chase, "India score enna?" returned "India scored 14/10 in 4.5 overs." Requests for Sachin Tendulkar, the ambiguous alias Yadav, a combined fours and sixes query and a conflicting team and innings were refused.

### Scheduled settlement

On a fresh local PostgreSQL database, LivePredictionIT obtained three HTTP 201 PENDING receipts for demo session 1, innings 1, eligible over 2. Persisted totals by delivery were 1 (wide), 4, 1, 1, 2, 2, 1. Six legal deliveries plus the wide gave 12 runs. After ball sequence 14 the leaderboard WebSocket frame and REST agreed.

| Receipt | FAN | Pick | Personal status | Points | Rank |
| --- | --- | --- | --- | --- | --- |
| 3 | Fan2 | 11+ | SCORED | 10 | 1 |
| 2 | Fan1 | 6-10 | SCORED | 3 | 2 |
| 1 | Fan0 | 0-5 | SCORED | 0 | 3 |

PredictionIT separately verified idempotent settlement, restart, voids, full 120 + 120 legal deliveries in session 2, cumulative awards of 10 and 0 and a clean session 3. The scheduled test controls delivery outcomes only. The full match test advances the simulator directly.

### Local AI probe

Use a quiet, disposable Phase 10A backend with its normal scheduler and an existing free provider allowance. Run the following from the project root.

```powershell
.\tests\verify-ai.ps1 -Port 8080 -ObserveSeconds 90
```

Enter the local ADMIN email and password when prompted or add `-UseToken` for a masked ADMIN token prompt. The script uses IPv4 loopback with redirects and proxies disabled. It posts two moderation samples and two questions once. Approved messages are visible in chat and the negative sample could also be stored if incorrectly approved. Use an isolated instance to avoid concurrent traffic affecting counter deltas.

Compare before, after and delta output. A 201 and 422 each require one validated moderation result. The paraphrase requires a validated ASK result and score answer. The refusal requires the standard refusal with no ASK success. Commentary needs both a new GENERATED row and a successful background call. A new GENERATED recap with three highlights is checked if an innings finishes. Observation is passive for up to 600 seconds. Cache hits, pacing, provider limits and session changes can leave checks unverified. Inspect counters before repeating. No keys were available during development. A loopback stub exercised the script, including the positive summary path.

In CoverageIT the mock-backed live window counted 9 GENERATED, 26 CACHED_AI and 0 FALLBACK across 35 persisted lines. Seven validated commentary batches and one recap succeeded. A restarted repair worker separately recorded 0 GENERATED, 0 CACHED_AI and 1 FALLBACK. These figures measure local classification and reuse only.
