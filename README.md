# Krikbuzz Live

**[Open the live demo](https://krikbuzz-live-indra.malaysiawest.cloudapp.azure.com)** · [Architecture](ARCHITECTURE.md) · [API](docs/API.md) · [Test evidence](tests/README.md) · [Azure deployment](docs/DEPLOYMENT.md)

Follow a simulated India vs Australia T20 match ball by ball. Predict the next over, compare standings, chat with fans and ask questions grounded in the scorecard. The simulator keeps playing through innings changes, match rollover and browser disconnects.

**Test login** · Watch as a guest or choose **Sign up** to create a fresh FAN account with your own email and a unique password. Sign in with that account to predict, post or ask a question. No shared account or administrator access is required.

## What works

| Requirement | Implementation | Evidence |
| --- | --- | --- |
| M1 · Authentication and roles | Implemented with JWT, FAN and ADMIN | Production signup and role logins |
| M2 · Live scoring | Implemented with persistent T20 sessions | Production score updates and rollover |
| M3 · Native WebSocket and replay | Implemented with sequence-based recovery | Production load and reconnect checks |
| M4 · Predictions and leaderboard | Implemented with transactional settlement | Two correct production picks earned 20 points |
| M5 · Moderated chat | Implemented with persistence and rate limits | Production two-user chat, rejection and throttling |
| M6 · Commentary and grounded Q&A | Implemented with constrained provider output | Production updates, answers, refusal and diagnostic activity |
| M7 · Responsive mobile UI | Implemented in React | Public guest scoreboard exercised, device coverage varies |
| G1 · Multi-instance Redis fan-out | **Not implemented** | One application instance |
| G2 · Three-highlight innings summary | Implemented | Local integration tests with controlled providers |
| Bonus · Offline scorecard PWA | Implemented | Local reload and recovery verified |
| Bonus · Voice Ask | Implemented | Real microphone verification pending |
| Bonus · Wicket Web Push | Implemented | Controlled delivery passed, external delivery pending |

On December 27, 2026 the developer measured **1,000 of 1,000** expected deliveries across 50 production clients, with 106 ms p95 latency and 9/9 reconnect payloads matching REST. See [measurement conditions and manual checks](tests/README.md#production-evidence).

## Stack

- **Client** · React 19, TypeScript 6, Vite 8, Tailwind CSS 4, Zustand, native WebSocket, service worker and IndexedDB.
- **Server** · Java 21, Spring Boot 4.2.0, MVC, Security, JPA, Flyway, PostgreSQL 18 and Maven Wrapper.
- **Operations** · Docker Compose on a single Azure VM, with Caddy serving the frontend and terminating HTTPS and WSS. See the [deployment and backup guide](docs/DEPLOYMENT.md).

## Local setup

Clone the [repository](https://github.com/Indraik/krikbuzz-live) and open its root in PowerShell. Install JDK 21 or 22 with JAVA_HOME set, Node.js 22.19 with npm and PostgreSQL 18 with its command-line tools on PATH. Maven is supplied by the wrapper.

### PostgreSQL

Use a dedicated local login with database creation privileges. To create one, run `createuser -U postgres -P --createdb krikbuzz_dev` and choose a password. Use that role when prompted. Skip database creation if the dedicated database already exists.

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

### Frontend

From the repository root in a second PowerShell terminal run

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev
```

Open the URL printed by Vite (normally http://localhost:5173). Vite proxies /api to http://localhost:8080 and /ws to ws://localhost:8080 with upgrades enabled. The WebSocket upgrade is public for spectators. If the backend is stopped, the page shows a retry action.

## Tests

From the repository root in PowerShell

```powershell
cd backend
.\mvnw.cmd clean test
cd ../frontend
node --experimental-strip-types --test tests/*.test.ts
npm.cmd run lint
npm.cmd run build
```

Latest local results were **99 backend tests** (66 default and 33 opt-in integration tests) and **51 frontend tests**. Run the [isolated PostgreSQL suites](tests/README.md#backend) separately to reproduce the backend total. The frontend has no npm test script. Offline reload and recovery were checked separately using a production build.

## API overview

| Access | Contract |
| --- | --- |
| Public | GET /api/health, POST /api/auth/signup and /api/auth/login |
| Public | GET /api/matches and /api/matches/demo/scorecard |
| Public | GET /api/matches/demo/balls?since=0 and native /ws?matchId=demo&since=0 |
| Public | GET leaderboard, chat history, commentary and completed innings summaries under /api/matches/demo |
| FAN or ADMIN | GET /api/auth/me and /api/matches/demo/predictions/me |
| FAN or ADMIN | POST predictions, chat, ask and notification opt-in or opt-out under /api/matches/demo |
| ADMIN | POST /api/matches/demo/simulate and GET /api/ai/diagnostics |

See [request bodies, response examples and replay rules](docs/API.md). Use the local [authentication examples](#authentication-examples) before trying authenticated examples.

## Known limitations

The live feed is simulated. One backend process admits at most 128 concurrent socket writers. Redis fan-out and the [100,000-fan design](ARCHITECTURE.md#scaling-to-100000-fans) are future work. The offline view is a saved snapshot. Speech and push depend on browser support and permission. Chat that requires moderation returns 503 when providers are unavailable.

## AI usage disclosure

- ChatGPT assisted planning, implementation prompts, architecture decisions, debugging, verification guidance and documentation review.
- OpenAI Codex assisted backend implementation, migrations, testing, deployment preparation, debugging and documentation.
- Gemini through Antigravity assisted the React UI, frontend integration, browser testing, PWA, push notifications and debugging.

At runtime, Groq and Gemini APIs support moderation, commentary, question classification and innings summaries. Recorded deliveries supply the statistics. The backend validates constrained selections, renders answers from facts and refuses unsupported questions. Commentary labels distinguish fresh provider selections (`GENERATED`), validated pattern reuse (`CACHED_AI`) and deterministic wording (`FALLBACK`). Minute and daily budgets reserve interactive capacity. Provider activity alone cannot establish the source of a particular line.

## Technical reference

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
| WEB_PUSH_ENABLED | Defaults to false |
| VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT | Required only when push is enabled |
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

Compose forwards the four push variables to the backend. Allow outbound DNS and HTTPS for browser push services.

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
