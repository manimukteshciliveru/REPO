# EduSync / EcoSync Production-Grade Upgrade Plan

## 1. Baseline System State
- **Git Commit Baseline**: `622e30ccdcbc0f652a58b5f243ae90e0cae5bc8e`
- **Client Build Baseline**: Succeeded in 1m 32s (Vite v7.3.1)
- **Client Lint Baseline**: 365 problems (333 errors, 32 warnings) across legacy codebase
- **Server Test Baseline**: 45 / 45 integrity & plumbing tests passing cleanly across 5 test suites
- **Branch**: `feature/edusync-ecosync-pipeline`
- **Target Mode**: Fully autonomous execution, single run. No remote push.

## 2. Core Architectural Findings & Risks
1. **Student Mastery Model**: Currently uses a heuristic calculation in `studentIntelligenceEngine.js`. Missing empirical time-decay, shrinkage towards population priors for low $n$, and formal weight renormalization when A/G events are absent.
2. **State Machine**: Knowledge status transitions need strict precedence ordering and property-based verification (exhaustiveness and mutually exclusive state mapping).
3. **Teacher Rating Reliability**: Uses single LLM generation over raw transcript (capped at 4,200 chars). Needs map-reduce for arbitrary transcript length, verbatim fuzzy verification of evidence quotes against source transcript, multi-run reliability estimation (median, disagreement), and speech delivery measurement grounded strictly in word-level timestamps.
4. **Assessment Generation (80/20)**: Currently guided solely by prompt text. Needs programmatic separation into primary and prerequisite buckets, validation pass, distractor plausibility verification, option shuffling, and integration testing with historical ledgers.
5. **Security & Privacy**: Transcripts, student queries, and doubts require delimited prompt boundaries, PII redaction (especially Indian academic naming and identification conventions), anonymous signed session tokens, and data privacy endpoints.
6. **Storage & Concurrency**: Needs Prisma event-sourcing schemas and repository abstractions, with backward-compatible file-based fallback and concurrency protection.

## 3. Execution Phases & Task Order
- **Phase 1: Correctness and Safety**
  - Task 1.1: Pure Mastery Model (`server/services/mastery/masteryModel.js`) + comprehensive unit & property tests.
  - Task 1.2: State Machine (`server/services/mastery/stateMachine.js`) with 9 states + exhaustiveness tests.
  - Task 1.3: Teacher Depth Trustworthiness (`teacherDepthEngine.js`) map-reduce, fuzzy evidence checking, multi-eval reliability, timestamp delivery metrics, dispute API.
  - Task 1.4: Schema Validation (Zod schemas for all LLM inputs/outputs + retry-repair mechanism).
  - Task 1.5: Enforced 80/20 Context Hierarchy in question synthesis + seeded-ledger integration tests.
  - Task 1.6: Security, Prompt Injection Delimiters, PII Redaction (`scrub.js`), Signed Guest Cookies, Data Rights.
- **Phase 2: Scale Foundations**
  - Task 2.1: Prisma Schema & Event-Sourced Repositories, concurrency tests, JSON-to-Postgres migration tooling.
  - Task 2.2: LLM Gateway with Circuit Breakers, degraded mode telemetry, cost/token tracking.
  - Task 2.3: Async Job Processing & Streaming (BullMQ / In-memory queue fallback, SSE streaming).
  - Task 2.4: Content Quality Gates (Server-side Mermaid & Code Sandbox interfaces).
  - Task 2.5: Observability (Pino structured logging, OpenTelemetry traces, Prometheus metrics, healthz/readyz).
- **Phase 3: Evaluation Harness**
  - Benchmarks for knowledge tracing, relevance scorer calibration, MCQ quality rater, teacher rater validity, claim softening.
- **Phase 4: Frontend, Accessibility, and Performance**
  - Route code-splitting, WCAG 2.2 AA fixes, Whiteboard note taking and undo/redo, degraded/verified UI indicators.
- **Phase 5: Documentation & CI**
  - Architecture runbook, migration docs, API specs, and GitHub Actions CI workflow.

