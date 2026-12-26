# Running the verification suite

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
foreach ($suite in @('DatabaseIT,AuthIT', 'SimulationIT', 'LiveSimulatorIT', 'WebSocketIT', 'PredictionIT', 'ChatIT', 'CoverageIT', 'WebSocketLoadIT')) {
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

LiveSimulatorIT enables automatic scheduling and verifies restart. WebSocketIT drives the transactional service on demand. PredictionIT uses a test-only delivery generator to force illegal deliveries, ties, lock races, partial overs, a restart and rollover. WebSocketLoadIT runs the real simulator, submits an isolated prediction and launches load and reconnect checks on an ephemeral local port. Allow several minutes for the full suite. Database and rollback tests run locally only.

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

A separate real reconnect started from cursor 21, disconnected after 24, replayed 25–27 and received 28–30 live. All nine payloads matched REST. A second integration run disconnected at 4, compared 253 messages through 257 against REST across innings and session boundaries, then verified live sequence 258. Internet and multi-instance performance remain unmeasured.

## Phase 1 checks

Run the [backend tests](../backend/src/test/java/com/krikbuzz/live/health/HealthControllerTest.java) with `.\mvnw.cmd clean test` inside backend. They use Spring MVC and the production security chain without database configuration.

## Manual browser checks

1. Start only Vite. Open the local URL and verify the unavailable message and Retry button.
2. Start Spring Boot with PostgreSQL configured. Choose Retry and verify the connected message. Confirm the network request goes to /api/health.
3. Throttle the request and verify the checking message and disabled check button. Check the five-second timeout.
4. At 320px and desktop widths, use Tab and Enter to switch themes and repeat the check. Verify visible focus and screen reader status announcements.
