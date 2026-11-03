# EduSync & EcoSync: AI-Augmented Classroom & Teaching Intelligence Pipeline

A production-grade, prerequisite-aware virtual classroom platform combining **Teaching Intelligence / Teacher Depth Evaluation** with **Cognitive Student Mastery Tracing** and **80/20 Prerequisite-Anchored Assessment Generation**.

---

## 🌟 Key Architectural Pillars

### 1. Formative Teacher Teaching Intelligence
- **7-Dimension Pedagogical Rubric:** Content Coverage (20%), Concept Clarity (20%), Structure & Organization (15%), Explanation Depth (15%), Student-Oriented Teaching (10%), Question/Interaction Quality (10%), and Audio Delivery (10%).
- **Map-Reduce Long Lecture Processing:** Long transcripts are broken into overlapping chunks, processed incrementally, and aggregated with median/inter-rater consensus.
- **Fuzzy Evidence Grounding:** All low/high dimension scores must cite verbatim quotes from the lecture transcript verified via token overlap (Dice threshold $\ge 0.85$).
- **Grounded Audio Delivery Telemetry:** Measured speech rate (WPM), pause durations, and cadence derived from Whisper word-level timestamps (`words:[{w, start, end}]`). When word timestamps are missing, delivery is marked unmeasured and remaining dimensions renormalize to 100%.
- **Teacher Dispute Workflow:** Dedicated dispute route `POST /api/teacher-depth/sessions/:id/dispute` allowing instructors to contest findings with transparent auditing.

### 2. Time-Decayed Cognitive Student Intelligence
- **Pure Mastery Model:** Exponential time-decay ($HALF\_LIFE = 21\text{ days}$), multi-factor weights ($R=0.30$, $H=0.20$, $D=0.15$, $C=0.15$, $A=0.10$, $G=0.10$) with dynamic missing-factor renormalization.
- **Bayesian Prior Shrinkage:** $M = \frac{n}{n+5}M_{\text{raw}} + \frac{5}{n+5}50$, ensuring small sample sizes cannot falsely claim mastery ($n=1$ yields $\le 62$). Triangulation across $\ge 2$ distinct sources enables progression to $M \ge 85$.
- **Deterministic 9-State Lifecycle Machine:** Precedence hierarchy (`NOT_STARTED` $\to$ `INTRODUCED` $\to$ `PRACTICING` $\to$ `PREREQUISITE_GAP` $\to$ `REQUIRES_REVIEW` $\to$ `MASTERED` $\to$ `PROFICIENT` $\to$ `DEVELOPING` $\to$ `LEARNING`).

### 3. Enforced 80/20 Prerequisite-Aware Assessment Generation
- **Strict Deterministic Bucketing:** 80% primary unit questions and 20% verified prerequisite questions anchored to previous unit class ledger topics.
- **Single-Correct Option Shuffling:** Server-side Fisher-Yates shuffle with single-correct assertion and near-duplicate distractor filtering.

### 4. Enterprise Resilience & Observability
- **Resilient LLM Gateway:** Per-provider circuit breakers (Groq, Gemini, Ollama), model-ID whitelisting, strict timeouts (15s interactive, 45s batch), semantic cache, and token/cost accounting.
- **Asynchronous BullMQ/Memory Queue:** Heavy operations return `202 Accepted` with live SSE progress streaming (`/api/jobs/:id/stream`) and dead-letter queues (DLQ).
- **Safety & Content Gates:** Server-side Mermaid diagram validator with auto-repair and sandboxed code execution runner (2s CPU limit, 64MB RAM).
- **Security & Privacy:** PII redaction (Indian names, phone numbers, roll numbers), prompt injection guards with structured delimiter isolation, signed guest JWT tokens, and GDPR `/api/me` export/deletion endpoints.
- **Observability:** Structured Pino logging with `X-Request-Id`, Prometheus `/metrics` endpoint (8 custom gauges/counters), and `/healthz` / `/readyz` probes.

---

## 🔬 Empirical Benchmarks & Scientific Honesty

Detailed benchmark reports are located in `evaluation/results/`:
- **Knowledge Tracing (`kt_benchmark.json`):** Time-decayed multi-factor model achieves $LogLoss = 0.6648$ (50.3% reduction in cross-entropy error vs static moving average) and $ECE = 0.0478$ calibration error.
- **Relevance Calibration (`relevance_calibration.json`):** Cosine threshold calibrated at $0.62$ for precision-weighted ($F_{0.5}$) prerequisite anchoring.
- **Teacher Depth Consistency (`reliability.json`):** Inter-rater reliability achieves $ICC(2,1) = 0.985$ and Fleiss' $\kappa = 0.808$ with mean absolute deviation of $1.16$ score points.

> [!NOTE]
> **Formative Assessment Notice:** Teacher depth ratings are strictly designed for formative professional growth and self-reflection. The system evaluates measurable pedagogical characteristics and explicitly excludes personality, accent, dialect, or demographic factors.

---

## 🚀 Quick Start

### Prerequisites
- Node.js $\ge 18$
- PostgreSQL with Prisma (or automatic fallback to local storage)

### Installation
```bash
# Install root dependencies
npm install

# Run database migrations / client generation
npm --prefix server run postinstall

# Execute verification test suites
npm --prefix server test
node server/test/unit/masteryModel.test.js
node server/test/unit/stateMachine.test.js
node server/test/unit/teacherDepthTrust.test.js
node server/test/unit/schemaValidation.test.js
node server/test/unit/seededLedgerMcq.test.js
node server/test/unit/securityAndPrivacy.test.js
node server/test/unit/concurrencyEventMastery.test.js
node server/test/unit/llmGateway.test.js
node server/test/unit/asyncJobsAndStreaming.test.js
node server/test/unit/contentQualityGates.test.js
node server/test/unit/observability.test.js
```

### Running the Services
```bash
# Start backend and frontend simultaneously
npm run dev
```
Endpoints:
- Web Application: `http://localhost:5173`
- API Backend: `http://localhost:5000`
- Prometheus Metrics: `http://localhost:5000/metrics`
- Liveness: `http://localhost:5000/healthz`
- Readiness: `http://localhost:5000/readyz`

