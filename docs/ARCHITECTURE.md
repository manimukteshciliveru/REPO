# EduSync / EcoSync — System Architecture

## 1. System Overview

EduSync/EcoSync is an AI-augmented virtual classroom platform with three pillars:

1. **Teacher Teaching Intelligence** — Analyzes lecture transcripts across 7 pedagogical dimensions, produces evidence-grounded scores, and maintains historical teaching profiles.
2. **Cognitive Student Mastery Tracing** — Tracks learning events through a time-decayed multi-factor mastery model and a deterministic 9-state knowledge lifecycle machine.
3. **Prerequisite-Aware MCQ Generation** — Generates quiz questions with enforced 80/20 primary/prerequisite bucketing anchored to verified class ledger entries.

## 2. Component Architecture

```mermaid
flowchart TD
    subgraph Client["Client (React/Vite :5173)"]
        UI["SPA Components"]
        WS["Socket.IO Client"]
    end

    subgraph API["API Gateway (Express :5000)"]
        MW["Middleware Stack"]
        CORS["CORS + Helmet + HPP"]
        CID["Correlation ID"]
        RL["Rate Limiter"]
        AUTH["Auth Middleware"]
    end

    subgraph Core["Core Services"]
        ECO["ecosyncEngine"]
        TDE["teacherDepthEngine"]
        SIE["studentIntelligenceEngine"]
        MM["masteryModel (pure)"]
        SM["stateMachine (pure)"]
    end

    subgraph AI["AI Infrastructure"]
        GW["LLM Gateway"]
        CB["Circuit Breakers"]
        WH["Whisper Pipeline"]
        SC["Semantic Cache"]
    end

    subgraph Queue["Async Processing"]
        JQ["JobQueue (Memory/BullMQ)"]
        SSE["SSE Stage Stream"]
        DLQ["Dead Letter Queue"]
    end

    subgraph Data["Data Layer"]
        PR["Prisma ORM"]
        PG["PostgreSQL"]
        FB["File Fallback (JSON)"]
        REPO["Repository Layer"]
    end

    subgraph Obs["Observability"]
        LOG["Pino JSON Logger"]
        PROM["Prometheus /metrics"]
        HEALTH["/healthz /readyz"]
    end

    UI -->|REST/SSE| API
    WS -->|WebSocket| API
    API --> Core
    Core --> AI
    Core --> REPO
    AI --> GW --> CB
    CB -->|Groq/Gemini/Ollama| LLM["External LLMs"]
    REPO --> PR --> PG
    REPO --> FB
    Core --> JQ
    JQ --> SSE
    JQ --> DLQ
    API --> Obs
```

## 3. Data Flows

### 3.1 Teacher Depth Evaluation Flow

1. Teacher uploads audio or pastes transcript via `POST /api/teacher-depth/analyze`
2. If audio: Whisper Pipeline transcribes with word-level timestamps `{w, start, end}`
3. Map-reduce segmenter splits transcript into overlapping chunks (no 4200-char truncation)
4. Each chunk evaluated by LLM across 7 dimensions with evidence quote extraction
5. Fuzzy token overlap verification (Dice ≥ 0.85) grounds every score to verbatim quotes
6. Multi-run aggregation: median, min, max, disagreement flag across runs
7. Delivery telemetry (WPM, pause analysis) computed from word timestamps; renormalized if unavailable
8. Results stored in `TeacherDepthSession` + `TeacherProfile` historical ledger updated
9. Class ledger entries (`ClassLedgerEntry`) record verified concepts for prerequisite anchoring

### 3.2 Student Mastery Tracing Flow

1. Learning event arrives (quiz attempt, assignment, game round)
2. Recorded in `LearningEvent` table (Postgres) or file fallback
3. `recomputeConcept(events, now)` computes factors R, H, D, C, A, G with time-decay weights
4. Undefined factors dropped, remaining weights renormalized to sum = 1.0
5. Bayesian shrinkage: M = (n/(n+K)) × M_raw + (K/(n+K)) × 50, where K=5 (or K=1 if ≥2 sources)
6. `deriveKnowledgeState()` maps score + context to one of 9 lifecycle states
7. Atomic upsert into `ConceptMastery` with advisory lock and optimistic version increment

### 3.3 MCQ Generation Flow

1. Request specifies unit, topic, and desired count
2. Class ledger lookup resolves verified prerequisite topics from prior units
3. Deterministic bucketing: 80% primary questions, 20% prerequisite-integrated questions
4. LLM synthesis per bucket with structured JSON schema enforcement
5. Zod schema validation with self-healing repair (max 2 retries)
6. Near-duplicate removal via normalized stem comparison
7. Server-side Fisher-Yates option shuffle with single-correct assertion
8. Compliance metadata attached: `{primaryCount, prerequisiteCount, ratio, anchors}`

## 4. Key Design Decisions

| ID | Decision | Rationale |
|---|---|---|
| D1 | Half-life = 21 days, K = 5 | Prevents small samples from claiming mastery; models realistic knowledge decay |
| D2 | Delivery renormalization | No signal > fake signal; remaining dimensions renormalize to 100% |
| D3 | File-based fallback | Classrooms may lack DB connectivity; graceful degradation over hard failure |
| D4 | In-memory queue | Identical API to BullMQ; swappable in production with Redis |
| D5 | Circuit breaker 5/30s/2 | Deterministic, testable; prevents retry storms during LLM outages |
| D6 | Model whitelist | Prevents prompt injection redirecting inference to unauthorized models |

Full decision log: [DECISIONS.md](file:///c:/Users/manim/OneDrive/Desktop/Kahoot_3/Demo_project/docs/DECISIONS.md)

## 5. Security Architecture

- **PII Scrubbing**: Indian names, +91 phone numbers, emails, college roll numbers redacted before LLM calls
- **Prompt Injection Defense**: Structured `<<<STUDENT_DATA>>>` delimiters isolate untrusted input from system prompts
- **Authentication**: JWT via cookie + header; signed `httpOnly` guest tokens for anonymous users
- **Rate Limiting**: Per-user RPM limiter + daily token budget enforcement returning 429 + Retry-After
- **GDPR Compliance**: `GET /api/me/data-export`, `DELETE /api/me/data`, `POST /api/me/consent`

## 6. Directory Layout

```
Demo_project/
├── client/                    # React/Vite SPA
│   └── src/
├── server/
│   ├── index.js               # Express app entry point
│   ├── lib/prisma.js           # Prisma client singleton
│   ├── middleware/             # Auth, correlationId, rate limiters
│   ├── prisma/schema.prisma    # 26 models (12 original + 14 EduSync)
│   ├── repositories/           # DB + file fallback data access
│   ├── routes/                 # REST endpoints
│   ├── services/
│   │   ├── mastery/            # masteryModel.js, stateMachine.js
│   │   ├── llm/gateway.js      # Circuit breaker LLM gateway
│   │   ├── queue/jobQueue.js   # Async job processing
│   │   ├── audio/              # Whisper transcription pipeline
│   │   ├── sandbox/            # Code execution runner
│   │   ├── validation/         # Zod schemas, Mermaid validator
│   │   └── privacy/scrub.js    # PII redaction
│   ├── test/unit/              # 11 test suites
│   └── utils/                  # Logger, metrics
├── evaluation/
│   ├── benchmarks/             # KT, relevance, MCQ quality, ICC
│   └── results/                # JSON benchmark outputs
├── scripts/                    # Migration and replay utilities
├── ops/grafana/                # Dashboard JSON
└── docs/                       # Architecture, decisions, progress, verification
```

