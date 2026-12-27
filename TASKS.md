# Delivery checklist

## Phase 1

- [x] Spring Boot foundation, PostgreSQL configuration, Flyway and protected routes
- [x] Public health endpoint and database-independent MVC security tests
- [x] Responsive Vite page, health request, retry, themes and development proxies
- [x] Project documentation, contributor rules and local secret exclusions

## Phase 2

- [x] Core and engagement migrations with constraints and indexes
- [x] Deterministic India and Australia lineups and persistent demo match
- [x] JPA entities, converters, repositories, row locking and replay queries
- [x] Database-independent prediction bucket tests
- [x] Opt-in PostgreSQL startup and rollback constraint checks

## Phase 3

- [x] Validated FAN signup, BCrypt login and authenticated current-user lookup
- [x] Stateless HS256 bearer verification, method-specific role enforcement, CORS and JSON errors
- [x] Optional insert-only administrator bootstrap
- [x] MVC security tests and HTTP verification on isolated PostgreSQL

## Phase 4

- [x] V4 persisted scheduler deadline, over progress and free-hit state
- [x] Deterministic T20 scoring, lineup rotation, session transitions and continuous demo scheduler
- [x] Public match summaries, scorecards and complete REST replay, plus ADMIN single-delivery advance
- [x] Immutable ball, over, innings and session-completion events published after commit
- [x] PostgreSQL concurrency, rollback, two accelerated cycles and live timing/restart verification

## Phase 5

- [x] Public native WebSocket upgrade, cursor validation and configurable browser origins
- [x] Match groups, bounded per-client delivery, ping/pong and cleanup
- [x] Ordered keyset replay, atomic handover, duplicate suppression and gap recovery
- [x] Real reconnect across innings and sessions, rollback silence and slow-client isolation
- [x] 50 local clients × 20 live balls, 1,000 received with maximum latency 122 ms

## Phase 6

- [x] JWT-derived prediction ownership, exact bucket validation and optional session guard
- [x] Match-row locking and physical-delivery cutoff, including wides and no-balls
- [x] Atomic 10/3/0 settlement, partial overs, voids and restart verification
- [x] Session-scoped personal history and deterministic public standings across both innings
- [x] After-commit leaderboard snapshots on the existing WebSocket, isolated from ball replay
- [x] 50 clients received matching standings and 1,000 of 1,000 ordered balls during settlement

## Phase 7

- [x] Authenticated chat writes, public keyset history and Unicode validation
- [x] Five attempts per rolling ten seconds per user and match with Retry-After
- [x] Local blocks, Groq primary, Gemini fallback and strict fail-closed decisions
- [x] Mock provider checks, isolated PostgreSQL persistence and rejection tests
- [x] After-commit chat on 50 sockets with standings and 1,000 ordered balls
- [ ] Verify live provider behavior when backend keys are available

## Phase 8

- [x] Bounded after-commit commentary batches, validated patterns, source tracking and restart repair
- [x] Session-scoped questions, fixed calculations, restricted intent classification and refusals
- [x] Historical innings summaries with three verified highlights and duplicate suppression
- [x] REST recovery, native socket updates, per-provider budgets, cooldowns and ADMIN counters
- [x] Mock inference, PostgreSQL integration and 50-client regression with delayed provider responses
- [ ] Live provider smoke test when runtime credentials are available

## Phase 9

- [x] Java 21 and Node/Caddy images, Compose stack, private database, optional Redis profile
- [x] Durable per-provider daily AI allowances with separate interactive capacity
- [x] Manual deploy, update, backup and public health checks with an Ubuntu VM guide
- [x] Local package builds, isolated PostgreSQL, Compose validation and local HTTPS/WSS replay
- [ ] Build and run containers on Docker Engine, verify public Azure HTTPS/WSS, reboot and exercise restore

## Phase 10A

- [x] Verify grounded count questions, named batting innings, zero values and refusals
- [x] Verify scheduled prediction settlement via HTTP, PostgreSQL and WebSocket and test full match rollover
- [x] Reuse validated commentary, pace misses and reserve recap capacity
- [x] Add feature counters and a local interactive ADMIN verification script
- [ ] Observe live provider responses with configured runtime keys (unavailable during local verification)

## Competition backlog

M1–M6 and G2 cover backend contracts. M5, M6 and G2 verification used mocked providers. M3 measurements cover one local backend. Frontend integration is managed separately and cross-instance delivery remains under G1.

- [x] M1 — Authentication and roles
- [x] M2 — Live feed and scoring
- [x] M3 — WebSocket realtime and reconnect replay
- [x] M4 — Predictions and leaderboard
- [x] M5 — Fan chat, rate limiting and AI moderation
- [x] M6 — AI commentary and grounded Q&A
- [ ] M7 — Responsive UI and accessibility
- [ ] G1 — Redis Pub/Sub across two instances
- [x] G2 — AI innings summary with three highlights
- [x] Bonus — Backend wicket Web Push, VAPID, match opt-ins and controlled delivery
- [x] Phase 11 deployment — Forward backend push settings and document stable VAPID setup.
- [ ] Bonus — Verify wicket notifications on real browsers with the service worker and deployed backend
- [ ] Bonus — Offline PWA scorecard
- [ ] Bonus — Voice Ask the Match
