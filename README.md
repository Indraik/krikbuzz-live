# Krikbuzz Live

Mobile-first cricket match centre for the India AI Open Full Stack Developer competition. Phase 1 delivers the application foundation and a connectivity page. The only public API is `GET /api/health`, which returns HTTP 200 and `{"status":"ok"}` when the application is running.

## Stack

- Java 21 target, Spring Boot 4.2.0, Maven Wrapper, MVC, Security, native WebSocket, Bean Validation, JPA, PostgreSQL and Flyway. Tests use JUnit Jupiter 5.14.4 and Mockito is available through the test starters.
- React, TypeScript, Vite, Tailwind CSS, React Router, Axios, Zustand and Lucide React. Use npm with the committed dependency lockfile.

## Local setup

Use JDK 21 or 22 with JAVA_HOME set, Node.js 22.19 or compatible, npm and a local PostgreSQL server. Create an empty database named `krikbuzz` owned by your local application role. Flyway needs permission to create its history table. No domain migrations exist yet.

### Backend

From the repository root in PowerShell, set these process environment variables in the terminal that starts the server. Spring Boot does not automatically load .env. The example file is a reference only. Do not commit local values.

```powershell
cd backend
$env:DB_URL = 'jdbc:postgresql://localhost:5432/krikbuzz'
$env:DB_USERNAME = Read-Host 'PostgreSQL role'
$env:DB_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host 'PostgreSQL password' -AsSecureString)).Password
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

Open the URL printed by Vite (normally http://localhost:5173). Vite proxies /api to http://localhost:8080 and /ws to ws://localhost:8080 with upgrades enabled. The WebSocket handler is pending. If the backend is stopped, the page shows a retry action.

### Environment variables

| Name | Purpose |
| --- | --- |
| DB_URL | Required PostgreSQL JDBC URL |
| DB_USERNAME | Required database role |
| DB_PASSWORD | Required local database password |
| JWT_SECRET | Reserved for authentication |
| GEMINI_API_KEY | Reserved for AI |
| GROQ_API_KEY | Reserved for AI |
| REDIS_URL | Reserved for Pub/Sub |

Leave reserved values empty. Keep secrets out of the frontend, including all VITE_ variables.

## Development commands

Run `.\mvnw.cmd clean test` from backend without PostgreSQL. Run `npm.cmd run build` and `npm.cmd run lint` from frontend. See [manual checks](tests/README.md) for browser scenarios.

## Feature completion

- [x] Public health check and default protection for other paths
- [x] Responsive connectivity page with loading, retry and light/dark themes
- [x] PostgreSQL and Flyway configuration
- [ ] Authentication, simulation, live delivery, replay and scoreboard
- [ ] Predictions, leaderboard, moderated chat and Redis scaling
- [ ] AI commentary, grounded Q&A and innings summaries
- [ ] Offline PWA, wicket notifications and voice questions

See [TASKS.md](TASKS.md) for tracking and [ARCHITECTURE.md](ARCHITECTURE.md) for design decisions.

## Test login

Pending. There are no application accounts or login endpoints in Phase 1.

## AI usage log

Phase 1 used OpenAI Codex to invoke Spring Initializr and create-vite, adapt the scaffolds, write configuration, health and security code, tests, UI, SVG assets and documentation, and run Maven and npm checks. No runtime AI integration or API keys were used.
