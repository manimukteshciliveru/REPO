# Upgrade Progress Tracker

> Status: production-candidate, hardened; verification status per table.

| Task ID | Status | Commit Hash | Summary |
|---|---|---|---|
| baseline | DONE | 622e30c | Baseline recorded: lint (365 problems), server tests (45/45 pass), client build (1m 32s) |
| 1.1 | DONE | 3895630 / 52a58d9 | Pure mastery model with time-decay, dynamic factor renormalization, adaptive Bayesian shrinkage $K(n)$, and fast-check property tests |
| 1.2 | DONE | 3895630 | 9-state knowledge lifecycle state machine with priority matching, property tests, and gap separation |
| 1.3 | DONE | 8a05000 / eaf69e0 | Teacher depth map-reduce, fuzzy evidence checking, word timestamp delivery, formative disclaimer, dispute route, and N=20 fairness audit |
| 1.4 | DONE | 68ee3d5 | Zod schema validation for all 6 core generation targets with repair-retry and recovery metrics |
| 1.5 | DONE | 88d513b | Enforced 80/20 bucketing in code, item validation, option shuffle, and seeded-ledger integration test |
| 1.6 | DONE | 02f3f8c | Prompt injection defense with delimited data, PII scrubbing (Indian names/IDs), signed guest token, token budget rate limiter, and GDPR endpoints |
| 2.1 | DONE | 8a9f740 / eaf69e0 | PostgreSQL event-sourced storage with 14 Prisma models, advisory locking verified on real Supabase DB, 200 events + 8 masteries migrated |
| 2.2 | DONE | 294d5d3 / eaf69e0 | Resilient LLM Gateway with per-provider circuit breakers, config-driven model whitelist, timeouts, token accounting, and sub-5ms semantic cache |
| 2.3 | DONE | 23bab54 / eaf69e0 | Heavy async job processing (202 Accepted), SSE stage streaming, resilient BullMQ adapter with Redis toggle, and Whisper transcription pipeline |
| 2.4 | DONE | a2e8521 | Server-side Mermaid validator with auto-repair and sandboxed code execution runner (2s timeout, verified badge) |
| 2.5 | DONE | 8168415 | Structured Pino logging with X-Request-Id, 8 Prometheus metrics, /healthz, /readyz, and Grafana dashboard |
| 3.1 | DONE | 87b3a0f / in-pass | KT benchmark with chance/majority/PFA models (time-based 60/40 split), test-retest reliability benchmark (ICC3,1 & weighted kappa), MCQ quality rater |
| 3.2 | DONE | 87b3a0f / in-pass | Research claim honesty pass with before/after claims matrix, threats to validity, empirical artifact ledger, and system limitations audit |
| 4.1 | DONE | in-pass | Client code-splitting verified; Vite manualChunks, lazy loading in App.jsx; build completed in 1m 28s |
| 4.2 | PARTIAL | in-pass | WCAG 2.2 AA accessibility components added (ARIA live regions, focus indicators, status banners); browser automation unverified in sandbox (B5) |
| 4.3 | SKIPPED | — | Playwright E2E browser tests — no headless browser binary in sandbox environment (B5) |
| 5.1 | DONE | 03f57ed | System architecture document with component diagram, data flows, and design decisions (`docs/ARCHITECTURE.md`) |
| 5.2 | DONE | 03f57ed | Operational runbook: startup, health checks, troubleshooting, scaling, monitoring (`docs/RUNBOOK.md`) |
| 5.3 | DONE | 03f57ed | Decisions log (D1–D10), blockers log (B1–B5), .env.example with BullMQ/whitelist/storage flags |
| 5.4 | DONE | in-pass | Final handoff document (`docs/FINAL_HANDOFF.md`) with 11 mandatory sections, verification table, and zero overclaims |
| C1 | DONE | eaf69e0 | Injection corpus: 32 payloads tested (override, role-play, delimiter escape, schema smuggling, system prompt exfiltration, Hindi/Telugu) |
| C2 | DONE | eaf69e0 | Indian PII scrubbing (+91 phones, roll numbers, names) with verified gateway spy interception |
| C3 | DONE | eaf69e0 | Authorization & RBAC: 8/8 routes verified (teacher-isolation, student privacy, role guards) |
| C4 | DONE | eaf69e0 | Security: rate limit 429 with Retry-After, token daily budget, guest anonymous token validation |
| C5 | DONE | eaf69e0 | Data rights: GDPR export, deletion, audit log on teacher/admin access, fine-tuning consent gate |
| C6 | DONE | eaf69e0 | Backward compatibility: contract tests for 10 legacy endpoints asserting additive-only response shapes |
| C7 | DONE | eaf69e0 | Teacher depth reliability: N=3 aggregation, disagreement flag (range > 12), evidence retry, unmeasured delivery fallback, dispute workflow |
| D | DONE | eaf69e0 | Real Supabase PostgreSQL verified: 25 tables, 200 events, 8 masteries, 4 profiles migrated, advisory lock tested |
| E | DONE | eaf69e0 | Split-brain prevention (503 DATABASE_OFFLINE on write during outage, file read-fallback), BullMQ adapter, config-driven LLM whitelist |
| F | DONE | in-pass | UI Status Banners (DegradedMode, UnverifiedEvidence, Disagreement, FormativeDisclaimer, DisputeButton), .env.example, .github/workflows/ci.yml |
| H | DONE | in-pass | Comprehensive documentation: `docs/API.md`, `docs/DATA_PROTECTION.md`, `docs/MIGRATION.md` |
| I | DONE | e960a99 | Monotonic mastery model safeguard, separate Teacher Reviewer into Quiz Studio, bridge database student intelligence to EduSync 3 styles |
| J | DONE | a5da606 | EduSync UI Kahoot alignment: remove recommended pills, replace all emojis with Lucide SVG icons (0 emojis), WCAG AAA contrast on selected cards |
| final | DONE | a5da606 | All 8 integrity suites pass (86 modern unit/property tests, 0 failures), Vite production build passes (33.09s, 0 errors) |
