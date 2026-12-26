# Architecture

## Current implementation

One Spring Boot service and one React application. The browser requests /api/health on page load and on manual recheck. MVC returns a fixed status DTO. Spring Security permits this GET and requires authentication elsewhere. The check measures HTTP reachability and does not query PostgreSQL. Normal startup requires PostgreSQL for Flyway and JPA validation. No domain tables, accounts, match handlers or AI calls exist.

## Planned modular monolith

Solid arrows show Phase 1 paths. Dotted arrows show future work. The boxes inside Spring Boot represent modules in one deployment.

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

## Planned modules and storage

- Identity will provide FAN and ADMIN permissions. Feature controllers will exchange DTOs and delegate business rules and transaction boundaries to services. Repositories will handle persistence.
- Matches will maintain the always-live `demo` match. Store deliveries with a unique match ID and sequence pair. Commit each ball and score change together before publishing. Read missed deliveries in sequence from PostgreSQL on reconnect.
- Predictions and chat will store submissions and moderation state in PostgreSQL. Derive standings from settled predictions.
- Native WebSocket JSON will deliver scores and chat. Redis Pub/Sub will relay events across instances. PostgreSQL remains authoritative because Pub/Sub cannot replay missed events.
- AI commentary and summaries will run asynchronously after score updates. Ground Q&A in stored match facts and acknowledge missing evidence. Provider errors must never delay scoring.
- The React client will add live views, offline support, notifications and voice input in later phases.

## Trade-offs

A single deployment simplifies transactions and local development while coupling module releases. Feature packages keep ownership clear. Flyway and Hibernate validation make schema changes explicit and require a configured database at startup. Focused MVC tests keep the health contract testable independently but leave database startup to integration testing. Asynchronous AI can arrive late, so future outputs should reference the relevant match and sequence.

See [API contracts](AGENTS.md) and [phase tracking](TASKS.md).
