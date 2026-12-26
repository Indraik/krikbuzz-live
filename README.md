# Krikbuzz Live

Mobile-first cricket match centre for the India AI Open Full Stack Developer competition. Phase 3 provides backend signup, login and current-user APIs. The UI remains a connectivity page. Public `GET /api/health` returns HTTP 200 and `{"status":"ok"}`.

## Stack

- Java 21 target, Spring Boot 4.2.0, Maven Wrapper, MVC, Security, native WebSocket, Bean Validation, JPA, PostgreSQL and Flyway. Tests use JUnit Jupiter 5.14.4 and Mockito is available through the test starters.
- React, TypeScript, Vite, Tailwind CSS, React Router, Axios, Zustand and Lucide React. Use npm with the committed dependency lockfile.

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

Startup applies [V1 core, V2 engagement and V3 demo seed](backend/src/main/resources/db/migration) before Hibernate validates the mappings. Keep applied scripts immutable. Add a new numbered migration for each change. From another PowerShell window check the local server and database.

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

Expect HTTP 200, three successful versions and 11 players each for India and Australia. A fresh installation has one enabled 20-over T20 match named `demo`, sequence zero and no sessions or balls. No accounts or predictions are seeded. HTTP health alone does not verify database contents.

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

### Frontend

From the repository root in a second PowerShell terminal run

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev
```

Open the URL printed by Vite (normally http://localhost:5173). Vite proxies /api to http://localhost:8080 and /ws to ws://localhost:8080 with upgrades enabled. The WebSocket handler is pending. If the backend is stopped, the page shows a retry action.

### Environment variables

| Name | Purpose |
| --- | --- |
| DB_URL | Required PostgreSQL JDBC URL |
| DB_USERNAME | Required database role |
| DB_PASSWORD | Required local database password |
| JWT_SECRET | Required standard Base64 encoding of at least 32 cryptographically random bytes |
| JWT_EXPIRATION_SECONDS | Optional positive integer, default 86400 (24 hours) |
| ADMIN_EMAIL | Optional bootstrap account email |
| ADMIN_PASSWORD | Optional bootstrap password, same policy as signup |
| ADMIN_NAME | Optional bootstrap display name |
| CORS_ALLOWED_ORIGINS | Comma-separated exact origins, default http://localhost:5173 |
| GEMINI_API_KEY | Reserved for AI |
| GROQ_API_KEY | Reserved for AI |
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
- [ ] Simulation, live delivery, replay and scoreboard
- [ ] Predictions, leaderboard, moderated chat and Redis scaling
- [ ] AI commentary, grounded Q&A and innings summaries
- [ ] Offline PWA, wicket notifications and voice questions

See [TASKS.md](TASKS.md) for tracking and [ARCHITECTURE.md](ARCHITECTURE.md) for design decisions.

## Test login

Register a local FAN or use the optional admin bootstrap above. No shared test credentials are published.

Phase 3 verification passed 14 database-independent tests and five integration tests on isolated PostgreSQL 18.1, plus the rollback SQL checks. The simulation authorization probe exists only in MVC tests.

## AI usage log

Phase 1 used OpenAI Codex to invoke Spring Initializr and create-vite, adapt the scaffolds, write configuration, health and security code, tests, UI, SVG assets and documentation, and run Maven and npm checks. No runtime AI integration or API keys were used.

Phase 2 used OpenAI Codex to design migrations and illustrative lineups, implement persistence mappings and repositories, write and run unit, startup and SQL checks against an isolated PostgreSQL instance, and update the architecture and competition checklist. No runtime AI features were added.

Phase 3 used OpenAI Codex to implement and test Spring Security JWT authentication, role enforcement, account creation, admin provisioning and sanitized errors, investigate Maven metadata warnings and update documentation. No runtime AI calls were added.
