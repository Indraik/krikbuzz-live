# Krikbuzz Live

Mobile-first cricket match centre for the India AI Open Full Stack Developer competition. Phase 4 adds continuous T20 scoring, replay and scorecard APIs alongside signup, login and current-user lookup. Phase 5 streams committed balls over native WebSockets. Phase 6 adds predictions and live session standings. Phase 7 adds persistent moderated chat. Phase 8 adds ball commentary, grounded questions and three-highlight innings summaries. See the [HTTP and WebSocket contract](docs/API.md). Public `GET /api/health` returns HTTP 200 and `{"status":"ok"}`.

## Stack

- Java 21 target, Spring Boot 4.2.0, Maven Wrapper, MVC, Security, native WebSocket, Bean Validation, JPA, PostgreSQL and Flyway. Tests use JUnit Jupiter 5.14.4 and Mockito is available through the test starters.
- React, TypeScript, Vite, Tailwind CSS, React Router, Axios, Zustand and Lucide React. Use npm with the committed dependency lockfile.

## Single-VM deployment

See the [Ubuntu 24.04 Azure guide](docs/DEPLOYMENT.md) for Docker Engine, Compose, DNS, Caddy HTTPS and WSS, private PostgreSQL, daily AI quotas, backups and updates. Production reads the ignored .env.production file through Compose. Only Caddy publishes ports. Deployment is manual.

## Local setup

Use JDK 21 or 22 with JAVA_HOME set, Node.js 22.19 or compatible, npm and PostgreSQL (verified on 18.1). Use a dedicated database named `krikbuzz` owned by your local application role. Flyway needs schema creation privileges. If the database does not exist, run the following with PostgreSQL tools on PATH and a role with CREATEDB permission.

```powershell
$owner = Read-Host 'PostgreSQL application role'
createdb -h localhost -p 5432 -U $owner -W -O $owner krikbuzz
```

Keep existing data intact. Inspect unrelated or non-empty schemas before startup. Never reset a database to resolve a Flyway error.

### Backend

From the repository root in PowerShell, set these process environment variables in the terminal that starts the server. Spring Boot does not automatically load .env. The example file is a reference only. Do not commit local values.

```powershell
cd backend
$env:DB_URL = 'jdbc:postgresql://localhost:5432/krikbuzz'
$env:DB_USERNAME = Read-Host 'PostgreSQL role'
$env:DB_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host 'PostgreSQL password' -AsSecureString)).Password
# Generate a new local signing key once per development session.
$key = New-Object byte[] 32
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
try { $rng.GetBytes($key) } finally { $rng.Dispose() }
$env:JWT_SECRET = [Convert]::ToBase64String($key)
[Array]::Clear($key, 0, $key.Length)
.\mvnw.cmd spring-boot:run
```

The backend listens on port 8080. In another terminal run `curl.exe -i http://localhost:8080/api/health`. On Linux use `sh mvnw` in place of `.\mvnw.cmd` with the same environment variables exported.

### PostgreSQL verification

Startup applies [V1 core, V2 engagement, V3 demo seed, V4 simulator state, V5 prediction voids, V6 daily AI budgets and V7 match push opt-ins](backend/src/main/resources/db/migration) before Hibernate validates the mappings. Keep applied scripts immutable. Add a new numbered migration for each change. From another PowerShell window check the local server and database.

```powershell
curl.exe -i http://localhost:8080/api/health
$role = Read-Host 'PostgreSQL application role'
@'
SELECT version, script, success FROM flyway_schema_history ORDER BY installed_rank;
SELECT t.name, count(p.id) AS players FROM teams t LEFT JOIN players p ON p.team_id=t.id GROUP BY t.name;
SELECT id, match_format, overs_per_innings, simulator_enabled, last_seq FROM matches;
SELECT (SELECT count(*) FROM match_sessions) AS sessions, (SELECT count(*) FROM balls) AS balls;
'@ | psql -X -h localhost -p 5432 -U $role -W -d krikbuzz -v ON_ERROR_STOP=1
```

Expect HTTP 200, seven successful versions and 11 players each for India and Australia. Flyway seeds one enabled 20-over T20 match named `demo` at sequence zero. With scheduling enabled, startup creates the first session and the counts grow. No accounts or predictions are seeded. HTTP health alone does not verify database contents.

For automated verification use a **separate, new test database**. In a fresh PowerShell terminal from the project root run the following with a local role that can create databases. The integration tests supply isolated keys and credentials, start Spring Boot on random loopback ports, validate migrations and seed data, take a match lock and exercise the HTTP APIs. AuthIT inserts test accounts. Its guard requires a loopback JDBC URL and the generated test database name below. The SQL constraint checks roll back their rows. Identity counters may advance. The test database remains available for inspection.

```powershell
cd backend
$db = 'krikbuzz_test_' + [guid]::NewGuid().ToString('N')
$env:DB_USERNAME = Read-Host 'PostgreSQL test role'
createdb -h localhost -p 5432 -U $env:DB_USERNAME -W $db
if ($LASTEXITCODE) { throw 'Test database creation failed' }
$env:DB_URL = "jdbc:postgresql://localhost:5432/$db"
$env:DB_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host 'PostgreSQL password' -AsSecureString)).Password
.\mvnw.cmd "-Dtest=DatabaseIT,AuthIT" test
if ($LASTEXITCODE) { throw 'Database integration check failed' }
psql -X -h localhost -p 5432 -U $env:DB_USERNAME -W -d $db -v ON_ERROR_STOP=1 -f ..\tests\constraints.sql
```

### Live T20 simulator

The scheduler starts automatically and resumes the latest running demo session. Every committed delivery advances lastSeq, including wides and no-balls. Leave SIMULATOR_ENABLED at its default for live use. Set it to false before startup for manual-only development. An ADMIN can still submit a bodyless POST to /api/matches/demo/simulate. The database fixture must be enabled. No API stops the simulator.

```powershell
$env:SIMULATOR_ENABLED = 'true'
$env:SIMULATOR_INTERVAL_MS = '2500'
# Start the backend with the database and JWT settings above.
.\mvnw.cmd spring-boot:run
```

In another terminal fetch a consistent snapshot and then replay from its cursor.

```powershell
$base = 'http://localhost:8080/api/matches'
Invoke-RestMethod $base
$card = Invoke-RestMethod "$base/demo/scorecard"
Start-Sleep -Seconds 3
Invoke-RestMethod "$base/demo/balls?since=$($card.lastSeq)"
```

See [match APIs](docs/API.md) for JSON, [architecture](ARCHITECTURE.md#continuous-simulation) for rules and limitations. Normal unit and integration tests disable scheduling or omit the scheduler entirely. Use a separate fresh test database for **each** command below, following the generated database name and environment setup above. The first exercises transactional and HTTP behavior including two accelerated cycles. The second explicitly opts into a real-time run and restart, which takes at least 48 seconds plus startup time.

```powershell
.\mvnw.cmd "-Dtest=SimulationIT" test
# Repeat the isolated database setup before the next command.
.\mvnw.cmd "-Dtest=LiveSimulatorIT" test
```

### Next-over predictions

After signing in, run the following before clearing the PowerShell session variable in the authentication example. The personal endpoint identifies the eligible over. Submitting the session ID protects against a stale page after rollover.

```powershell
$match = 'http://localhost:8080/api/matches/demo'
$headers = @{ Authorization = "Bearer $($session.token)" }
$mine = Invoke-RestMethod "$match/predictions/me" -Headers $headers
if ($mine.canPredict) {
    $pick = @{ innings = $mine.innings; over = $mine.eligibleOver; bucket = '6-10'; sessionId = $mine.sessionId }
    Invoke-RestMethod "$match/predictions" -Method Post -Headers $headers -ContentType 'application/json' -Body ($pick | ConvertTo-Json)
}
Invoke-RestMethod "$match/leaderboard"
Remove-Variable headers
```

Choose 0-5, 6-10 or 11+. A wide or no-ball locks the over immediately. Refresh predictions/me on a 409. Exact predictions earn 10 points, adjacent picks 3 and opposite picks 0. Partial final overs use runs actually scored. Never-started overs are void. Standings combine both innings and reset each session. See [API examples](docs/API.md#post-apimatchesidpredictions) and [all nine scores](ARCHITECTURE.md#prediction-settlement).

### Fan chat

Set one or both provider keys in the backend process before startup. For example, use this in the same terminal as the database and JWT setup.

```powershell
$env:GROQ_API_KEY = [System.Net.NetworkCredential]::new('', (Read-Host 'Groq key' -AsSecureString)).Password
$env:GEMINI_API_KEY = [System.Net.NetworkCredential]::new('', (Read-Host 'Gemini key' -AsSecureString)).Password
```

Chat history is public. Sign in to post. Only use non-sensitive text. Groq receives the message for moderation and Gemini may receive it on fallback. Approved posts identify the author publicly. With a session from the authentication example, try the following in a separate terminal.

```powershell
$chat = 'http://localhost:8080/api/matches/demo/chat'
Invoke-RestMethod $chat -Method Post -Headers @{ Authorization = "Bearer $($session.token)" } -ContentType 'application/json' -Body '{"text":"What a fantastic six!"}'
Invoke-RestMethod "$($chat)?limit=50"
```

A local filter rejects obvious violations before AI. Groq uses [Chat Completions JSON mode](https://console.groq.com/docs/structured-outputs) with a [production model](https://console.groq.com/docs/models). Gemini uses [generateContent](https://ai.google.dev/api/generate-content) with [Gemini Flash](https://ai.google.dev/gemini-api/docs/models/gemini-3.6-flash). Select models compatible with these JSON formats. The server accepts only validated approvals. Rejection returns 422. Missing keys, disabled AI or exhausted providers leave history and scoring available and return 503 for messages that require AI. The sixth attempt in a rolling ten seconds per user and match returns 429 with Retry-After. See [chat contracts](docs/API.md#post-apimatchesidchat) and [privacy and limits](ARCHITECTURE.md#fan-chat).

### Commentary, Ask the Match and innings summaries

Use the same backend Groq and Gemini settings as chat. No new credentials or database migration are required. Without keys, cricket facts still drive commentary, answers and summaries. AI_MODERATION_ENABLED controls chat only. A configured provider can be called automatically for live deliveries and completed innings. Set both RPM caps to zero to prevent all inference. Review your provider plan before enabling keys. No billing settings are changed.

With the backend running and a signed-in session from the authentication example, run these commands in PowerShell.

```powershell
$m = 'http://localhost:8080/api/matches/demo'
Invoke-RestMethod "$m/commentary?since=0&limit=50"
Invoke-RestMethod "$m/ask" -Method Post -Headers @{ Authorization = "Bearer $($session.token)" } -ContentType 'application/json' -Body '{"question":"Who is the top scorer?"}'
# After the first innings finishes
Invoke-RestMethod "$m/innings/1/summary"
```

The public socket carries commentary and innings_summary alongside the ball, chat and leaderboard frames. Merge late commentary by ballSeq and sessionId. Only ball frames advance replay. See [payloads and recovery](docs/API.md#get-apimatchesidcommentarysince0limit50), [grounding and quotas](ARCHITECTURE.md#grounded-match-coverage) and [verification](tests/README.md#phase-8-verification).

### Wicket Web Push

Push is optional. The server starts with WEB_PUSH_ENABLED=false and no keys. See the [public key, opt-in and opt-out contracts](docs/API.md#wicket-web-push). For a local session with Node and npm, generate a fresh pair once using the [web-push CLI](https://github.com/web-push-libs/web-push). This PowerShell command captures the output without displaying either key.

```powershell
$pair = npx.cmd --yes web-push@3.6.7 generate-vapid-keys --json | ConvertFrom-Json
if (!$pair.publicKey -or !$pair.privateKey) { throw 'VAPID generation failed' }
$env:VAPID_PUBLIC_KEY = $pair.publicKey
$env:VAPID_PRIVATE_KEY = $pair.privateKey
$env:VAPID_SUBJECT = 'mailto:replace-with-your-contact@example.org'
$env:WEB_PUSH_ENABLED = 'true'
Remove-Variable pair
```

Replace the contact with an operator email URI or HTTPS contact URL. Run the backend from this shell with its usual database and JWT settings. Keep a stable pair in private backend configuration across restarts. Rotation requires re-subscribing browsers. Never commit credentials, print subscription JSON or forward secrets to Vite. Only the public key is available through the API. Missing or mismatched enabled credentials stop startup.

Use HTTPS or a secure localhost context with a service worker, Notifications and PushManager support. A user gesture should request permission. Subscribe with userVisibleOnly and the decoded applicationServerKey, then register the browser JSON with a FAN or ADMIN bearer token. Register each chosen match separately. Refresh on browser subscription change. Remove the match opt-in before logout on shared devices. Unsubscribe the browser when no opt-ins remain. A provider can expire a device and the backend removes it on 404 or 410.

**Docker handoff for the deployment owner.** Forward WEB_PUSH_ENABLED (default false), VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT to the backend container only via its runtime environment. Ensure outbound DNS and HTTPS to the allowed browser services. No additional public port or proxy route is required. Compose and Azure configuration are managed separately.

**Real-device acceptance.** With the browser integration installed, check the key endpoint over HTTPS, sign in, grant permission and opt into demo twice. Background the tab and compare the next wicket alert with the recorded ball. Verify a single visible alert, same-origin click handling, no alerts on ordinary balls or replay and no further alerts after opt-out. Test each supported browser family separately. The backend uses best-effort delivery with a 60-second freshness limit. See [failure handling](ARCHITECTURE.md#wicket-web-push).

### Native live feed

Read the current scorecard and open a native browser WebSocket using its lastSeq. This example assumes a same-origin HTTPS deployment or the Vite development proxy.

```js
const { lastSeq } = await fetch('/api/matches/demo/scorecard').then(r => r.json())
const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
const socket = new WebSocket(`${protocol}//${location.host}/ws?matchId=demo&since=${lastSeq}`)
socket.onmessage = event => console.log(JSON.parse(event.data))
```

Handle messages by type. Only ball messages change the cursor. Merge chat frames and REST history by message ID on connection and reconnect. Replace standings on leaderboard messages and refresh the REST leaderboard on reconnect. Reconnect using the last sequence actually applied. The server replays subsequent deliveries before continuing live. Omit since for full history. Spectators need no JWT. Production origins use CORS_ALLOWED_ORIGINS. Terminate TLS at the server or a WebSocket-capable reverse proxy and forward the HTTP upgrade. Use one backend instance until shared fan-out is implemented. See [ordering and limits](ARCHITECTURE.md#ordered-handover) and [repeatable tests](tests/README.md).

### Frontend

From the repository root in a second PowerShell terminal run

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev
```

Open the URL printed by Vite (normally http://localhost:5173). Vite proxies /api to http://localhost:8080 and /ws to ws://localhost:8080 with upgrades enabled. The WebSocket upgrade is public for spectators. If the backend is stopped, the page shows a retry action.

### Environment variables

| Name | Purpose |
| --- | --- |
| DB_URL | Required PostgreSQL JDBC URL |
| DB_USERNAME | Required database role |
| DB_PASSWORD | Required local database password |
| SIMULATOR_ENABLED | Automatic demo scheduling, default true |
| SIMULATOR_INTERVAL_MS | Positive delivery interval in milliseconds, default 2500 |
| JWT_SECRET | Required standard Base64 encoding of at least 32 cryptographically random bytes |
| JWT_EXPIRATION_SECONDS | Optional positive integer, default 86400 (24 hours) |
| ADMIN_EMAIL | Optional bootstrap account email |
| ADMIN_PASSWORD | Optional bootstrap password, same policy as signup |
| ADMIN_NAME | Optional bootstrap display name |
| CORS_ALLOWED_ORIGINS | Comma-separated exact origins, default http://localhost:5173 |
| GROQ_API_KEY | Primary backend moderation key |
| GROQ_MODEL | Default openai/gpt-oss-20b |
| GEMINI_API_KEY | Fallback backend key, also usable alone |
| GEMINI_MODEL | Default gemini-3.6-flash |
| AI_MODERATION_ENABLED | Default true. False prevents AI calls and approvals |
| AI_TIMEOUT_MS | Per provider, 1–15000 ms, default 4000 |
| GROQ_RPM | Rolling 60-second request cap for Groq, default 8 |
| GROQ_RPD | Groq daily cap, default 80 |
| GEMINI_RPM | Rolling 60-second request cap for Gemini, default 4 |
| GEMINI_RPD | Gemini daily cap, default 20 |
| AI_CHAT_CONCURRENCY | Chat provider workers, default 8 |
| AI_ASK_CONCURRENCY | Interactive question workers, default 4 |
| AI_BACKGROUND_CONCURRENCY | Background provider workers, default 2 |
| REDIS_URL | Reserved for Pub/Sub |

Leave reserved values empty. Keep secrets out of the frontend, including all VITE_ variables.

Use a stable signing key shared by the backend instances of a single environment. Generating a new key invalidates previous tokens. Startup rejects missing, malformed or undersized keys. Omit optional variables to use defaults.

### Optional administrator

To provision a new admin, set all three variables in the backend terminal before starting the application.

```powershell
$env:ADMIN_NAME = Read-Host 'Admin name'
$env:ADMIN_EMAIL = Read-Host 'Admin email'
$env:ADMIN_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host 'Admin password' -AsSecureString)).Password
```

Missing or blank values disable bootstrap. Invalid complete settings fail startup. An existing account retains its password, name and role, including a FAN with the same email. Remove the three variables from the startup environment after provisioning. There is no seeded password.

### Authentication examples

In another PowerShell terminal, register a fresh test account. Use a nonblank name of up to 100 characters, a valid email of up to 254 characters and a nonblank password of at least 8 characters and at most 72 UTF-8 bytes. Password whitespace is preserved. The commands keep tokens out of console output.

```powershell
$base = 'http://localhost:8080/api/auth'
$email = Read-Host 'New test email'
$password = [System.Net.NetworkCredential]::new('', (Read-Host 'Test password' -AsSecureString)).Password
$signup = @{ name = 'Indra'; email = $email; password = $password } | ConvertTo-Json
$registered = Invoke-RestMethod -Method Post -Uri "$base/signup" -ContentType 'application/json; charset=utf-8' -Body $signup
$registered.user
$login = @{ email = $email; password = $password } | ConvertTo-Json
$session = Invoke-RestMethod -Method Post -Uri "$base/login" -ContentType 'application/json; charset=utf-8' -Body $login
Invoke-RestMethod -Uri "$base/me" -Headers @{ Authorization = "Bearer $($session.token)" }
Remove-Variable password, signup, login, registered, session
```

Signup returns 201 with a token and FAN user. Login returns 200 with a fresh token and the same safe user shape. GET /api/auth/me returns id, email, name and role directly. Use HTTPS outside local development. Send tokens only in the Authorization header. Validation errors return 400, invalid credentials or bearer tokens 401, forbidden operations 403 and duplicate email 409. See [role enforcement](ARCHITECTURE.md#authentication-and-authorization).

## Development commands

Run `.\mvnw.cmd clean test` from backend without PostgreSQL. Run `npm.cmd run build` and `npm.cmd run lint` from frontend. See [manual checks](tests/README.md) for browser scenarios.

## Feature completion

- [x] Public health check and default protection for other paths
- [x] Responsive connectivity page with loading, retry and light/dark themes
- [x] PostgreSQL schema, Flyway migrations, JPA repositories and demo fixture
- [x] Backend authentication and FAN/ADMIN role enforcement
- [x] Continuous T20 simulation, live scoring, REST replay and scorecard
- [x] Native WebSocket fan-out, ordered replay and reconnect on one backend instance
- [x] Next-over predictions and live session leaderboard
- [x] Moderated backend chat, public history and rolling rate limits (mock provider verification)
- [ ] Redis scaling
- [x] Backend commentary, grounded Q&A and three-highlight innings summaries (mock provider verification)
- [x] Wicket Web Push backend and controlled delivery tests
- [ ] Browser notification verification, offline PWA and voice questions

See [TASKS.md](TASKS.md) for tracking and [ARCHITECTURE.md](ARCHITECTURE.md) for design decisions.

## Test login

Register a local FAN or use the optional admin bootstrap above. No shared test credentials are published.

Phase 3 verification passed 14 database-independent tests and five integration tests on isolated PostgreSQL 18.1, plus the rollback SQL checks. Phase 4 adds the real ADMIN operation and tests it over HTTP.

## AI usage log

### Wicket notification backend

OpenAI Codex implemented opt-in, VAPID delivery, tests and documentation. Automated tests use synthetic browser keys and controlled transport. No AI inference is involved in alert content.

### Phase 10A

OpenAI Codex updated grounded questions, commentary reuse, quotas and provider diagnostics. Local PostgreSQL checks used scheduled deliveries for settlement and mock inference for AI coverage. See [verification instructions and evidence](tests/README.md#phase-10a-verification) for the interactive ADMIN probe. Live provider responses remain unverified.

Phase 1 used OpenAI Codex to invoke Spring Initializr and create-vite, adapt the scaffolds, write configuration, health and security code, tests, UI, SVG assets and documentation, and run Maven and npm checks. No runtime AI integration or API keys were used.

Phase 2 used OpenAI Codex to design migrations and illustrative lineups, implement persistence mappings and repositories, write and run unit, startup and SQL checks against an isolated PostgreSQL instance, and update the architecture and competition checklist. No runtime AI features were added.

Phase 3 used OpenAI Codex to implement and test Spring Security JWT authentication, role enforcement, account creation, admin provisioning and sanitized errors, investigate Maven metadata warnings and update documentation. No runtime AI calls were added.

Phase 4 used OpenAI Codex for scoring rules, migration V4, transactional scheduling, match DTOs, REST APIs, after-commit events, tests and documentation. Match outcomes are simulated locally with weighted random generation. No runtime AI or WebSocket transport is involved.

### Phase 4 verification

On an isolated PostgreSQL 18.1 cluster, the first 20 automatic deliveries produced 23/1 from 19 legal balls. The 19 measured intervals ranged from 2305 to 2621 ms and averaged 2546.8 ms. The restarted process continued session 1 at sequence 22 after sequence 21 committed during shutdown. A separate accelerated run completed games at sequences 246 and 495 and entered a third session. Outcomes vary with random generation.

### Phase 5 verification

A same-host Node.js test observed 50 real native WebSocket clients over 20 automatic deliveries each. All 1,000 deliveries matched REST replay. Latency from pre-insert timestamp through receipt averaged 37.059 ms, p95 was 117 ms and the maximum was 122 ms. The reconnect test resumed at 24, recovered 25–27 and stayed live through 30. These are local measurements. See [test details](tests/README.md#phase-5-measurements).

Phase 5 used OpenAI Codex to implement the Spring WebSocket handler, PostgreSQL replay, per-client writers, automated tests, Node load harness and protocol documentation. No runtime AI integration was added.

### Phase 6 verification

The isolated PostgreSQL scenarios verified concurrent duplicate submissions, a no-ball that won the row-lock race, transactional rollback, settlement retries, user history through restart, all ranking tie-breakers and session rollover. With prediction settlement during the Node benchmark, 50 clients received identical standings and all 1,000 balls matched REST. The mean was 48.593 ms, p95 was 116 ms and the maximum was 201 ms. See [test commands and results](tests/README.md#phase-6-verification).

Phase 6 used OpenAI Codex to implement prediction locking, the V5 void marker, transactional scoring, session standings, WebSocket integration and tests, and to document the contracts and local measurements. Prediction outcomes are calculated from persisted deliveries. No runtime AI service is involved.

### Phase 7 verification and AI usage log

OpenAI Codex implemented chat admission, history, moderation adapters, after-commit delivery, tests and documentation. At Phase 7 runtime AI was limited to chat moderation. Automated verification used mock HTTP responses and test doubles. Neither provider key was present, so no live inference was verified. On isolated PostgreSQL, 50 local clients received 500 chat frames, matching standings and 1,000 ordered balls with a maximum ball latency of 302 ms. See [verification details](tests/README.md#phase-7-verification).

### Phase 8 verification and AI usage log

OpenAI Codex implemented constrained commentary and summary generation, request budgets, grounded question handling, recovery, tests and documentation. Runtime use shares the Groq and Gemini clients. Only model selections that pass server validation are accepted. The automated tests used mock inference. Neither provider key was present, so live inference, model quality and external latency remain unverified.

With three-second mock commentary calls, all 50 clients received 20 ordered deliveries and matching commentary, plus ten chat messages each and matching standings. Ball latency averaged 47.972 ms and peaked at 131 ms. Of the 20 lines, nine used mock model selections, four reused validated patterns and seven used deterministic fallback. See [Phase 8 verification](tests/README.md#phase-8-verification).

### Phase 9 preparation and AI usage log

OpenAI Codex prepared the single-VM stack, scripts, deployment guide, persistent daily quota checks and tests. Local checks covered the Maven package, clean frontend build, Compose configuration, Caddy HTTPS and WSS with a local CA, isolated PostgreSQL and a backup catalogue. Docker Engine and public Azure deployment were not exercised. No production keys or inference calls were used.
