# Submission checklist

[Live demo](https://krikbuzz-live-indra.malaysiawest.cloudapp.azure.com) | [Production evidence](tests/README.md#production-evidence) | [API](docs/API.md)

## Implemented

- [x] M1 Authentication and FAN/ADMIN roles
- [x] M2 Persistent simulation and scoring
- [x] M3 Native WebSocket fan-out and ordered replay
- [x] M4 Predictions and live leaderboard
- [x] M5 Persistent moderated chat and rate limiting
- [x] M6 Commentary and grounded match questions
- [x] M7 Responsive mobile UI
- [x] G2 Three-highlight innings summaries
- [x] Offline scorecard PWA including local offline reload and recovery
- [x] Voice Ask browser integration
- [x] Wicket Web Push registration, delivery and service worker
- [x] Single-VM deployment and developer-reported production checks on December 27, 2026

## Open work

- [ ] G1 Redis multi-instance fan-out is not implemented
- [ ] Verify voice questions with a real microphone
- [ ] Verify end-to-end push delivery on an external browser device
- [ ] Confirm production recovery from a VM reboot and backup restore in a controlled exercise

## Engineering history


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

## Phase 8

- [x] Bounded after-commit commentary batches, validated patterns, source tracking and restart repair
- [x] Session-scoped questions, fixed calculations, restricted intent classification and refusals
- [x] Historical innings summaries with three verified highlights and duplicate suppression
- [x] REST recovery, native socket updates, per-provider budgets, cooldowns and ADMIN counters
- [x] Mock inference, PostgreSQL integration and 50-client regression with delayed provider responses

## Phase 9

- [x] Java 21 and Node/Caddy images, Compose stack, private database, optional Redis profile
- [x] Durable per-provider daily AI allowances with separate interactive capacity
- [x] Manual deploy, update, backup and public health checks with an Ubuntu VM guide
- [x] Local package builds, isolated PostgreSQL, Compose validation and local HTTPS/WSS replay

## Phase 10A

- [x] Verify grounded count questions, named batting innings, zero values and refusals
- [x] Verify scheduled prediction settlement via HTTP, PostgreSQL and WebSocket and test full match rollover
- [x] Reuse validated commentary, pace misses and reserve recap capacity
- [x] Add feature counters and a local interactive ADMIN verification script
