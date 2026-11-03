# EduSync / EcoSync — Operational Runbook

## 1. Startup

### Prerequisites
- Node.js >= 18
- PostgreSQL 15+ (optional — system falls back to JSON file storage)
- Redis (optional — required only for BullMQ production queue; in-memory queue used otherwise)

### Environment Setup
```bash
cp server/.env.example server/.env
# Edit .env with your values (see .env.example comments for each variable)
```

### Start Development
```bash
# Server (port 5000)
npm --prefix server run dev

# Client (port 5173)
npm --prefix client run dev
```

### Start Production
```bash
npm --prefix server start
npm --prefix client run build
# Serve client/dist via Nginx or similar
```

---

## 2. Health Check Endpoints

| Endpoint | Method | Purpose | Healthy Response |
|---|---|---|---|
| `/healthz` | GET | Liveness probe — is the process alive? | `200 { status: "ok", uptime: <seconds> }` |
| `/readyz` | GET | Readiness probe — are dependencies available? | `200 { ready: true, components: { db, llm, queue } }` |
| `/metrics` | GET | Prometheus metrics scrape endpoint | Prometheus text format |

### Kubernetes / Docker Compose Example
```yaml
healthcheck:
  test: ["CMD", "curl", "-f", "http://localhost:5000/healthz"]
  interval: 30s
  timeout: 5s
  retries: 3
```

---

## 3. Prometheus Metrics

8 custom metrics are exported at `/metrics`:

| Metric | Type | Description |
|---|---|---|
| `edusync_http_request_duration_seconds` | Histogram | Request latency by route/method/status |
| `edusync_http_requests_total` | Counter | Total requests by route/method/status |
| `edusync_llm_requests_total` | Counter | LLM calls by provider/model/status |
| `edusync_llm_latency_seconds` | Histogram | LLM response time by provider |
| `edusync_llm_tokens_total` | Counter | Token consumption by provider/direction |
| `edusync_mastery_computations_total` | Counter | Mastery score recomputations |
| `edusync_schema_validations_total` | Counter | Schema validation outcomes |
| `edusync_circuit_breaker_state` | Gauge | Circuit breaker state per provider (0=CLOSED, 1=OPEN, 2=HALF_OPEN) |

### Grafana Dashboard
Pre-built dashboard: `ops/grafana/edusync-dashboard.json`
Import into Grafana → Dashboards → Import → Upload JSON.

---

## 4. Troubleshooting

### Database Unreachable
**Symptom**: `/readyz` shows `db: { ok: false }`, Prisma error logs in console.
**Impact**: System auto-falls back to JSON file storage. Reads from `server/data/*.json`.
**Fix**: Check `DATABASE_URL` in `.env`. Verify PostgreSQL is running and reachable. The system retries DB probe every 30 seconds automatically.

### Circuit Breaker Tripped (LLM Provider Down)
**Symptom**: LLM calls return `503 Service Unavailable`. `/readyz` shows `llm: { ok: false, provider: "groq", state: "OPEN" }`. Metric `edusync_circuit_breaker_state{provider="groq"}` = 1.
**Impact**: All LLM-dependent operations (MCQ generation, curriculum generation, teacher depth) fail for that provider.
**Fix**: Wait 30 seconds (auto-cooldown to HALF_OPEN). Next 2 successful calls reset to CLOSED. If persistent, check provider status page or rotate to alternative provider via `LLM_DEFAULT_PROVIDER` env var.

### High LLM Latency
**Symptom**: `edusync_llm_latency_seconds` histogram shows p95 > 10s.
**Fix**: Check `LLM_TIMEOUT_MS` (default 30000). Consider reducing `LLM_MAX_TOKENS` or switching to a faster model. Check provider rate limits.

### Stuck Async Jobs
**Symptom**: Job stays in `RUNNING` state. `GET /api/jobs/:id` shows no progress.
**Fix**: Jobs have a built-in timeout. Check DLQ for failed jobs. If using in-memory queue, a server restart clears all pending jobs (non-persistent). In production with BullMQ/Redis, use `bull-board` or Redis CLI to inspect.

### Rate Limit Exceeded
**Symptom**: API returns `429 Too Many Requests` with `Retry-After` header.
**Fix**: Wait for the `Retry-After` period. Check `LLM_RPM_LIMIT` and `LLM_DAILY_TOKEN_BUDGET` in `.env`. Per-user limits reset daily at midnight UTC.

### Schema Validation Failures
**Symptom**: Log entries with `schema_validation_failed`. Metric `edusync_schema_validations_total{result="repair_success"}` increasing.
**Fix**: The system auto-repairs common LLM output malformations (max 2 retries). If `repair_failed` count is high, the LLM model may need adjustment. Check `LLM_DEFAULT_MODEL`.

---

## 5. Scaling Guide

### Connection Pool
- `DATABASE_POOL_SIZE` (default 20): Increase for high-concurrency deployments.
- Formula: `pool_size = (num_cores * 2) + number_of_disks`
- Pool timeout: 20 seconds (hardcoded in Prisma config).

### Queue Scaling
- **Development**: In-memory queue (single process, non-persistent).
- **Production**: Switch to BullMQ by setting `QUEUE_BACKEND=bullmq` and providing `REDIS_URL`.
- BullMQ supports multiple workers, job priorities, and persistent retry.

### Horizontal Scaling
- Server is stateless (all state in DB/Redis). Deploy multiple instances behind a load balancer.
- Ensure all instances share the same `DATABASE_URL` and `REDIS_URL`.
- Sticky sessions NOT required (no server-side session state).

---

## 6. Backup & Recovery

### JSON Fallback Files
Located in `server/data/`:
- `ecosync_learning_events.json` — Learning event history
- `ecosync_concept_mastery.json` — Current mastery state
- `ecosync_sessions.json` — Session data

These files are automatically maintained when DB is unreachable and serve as the read fallback.

### Database Migration (JSON → PostgreSQL)
```bash
node scripts/migrate-json-to-postgres.js
```
Reads all JSON fallback files and inserts into PostgreSQL tables. Idempotent — safe to re-run.

### Mastery Score Replay
```bash
node scripts/recompute-mastery.js
```
Replays all learning events through the mastery model and state machine. Use after:
- Changing mastery model parameters (half-life, weights)
- Recovering from data corruption
- Auditing score correctness

---

## 7. Environment Variables Reference

See `server/.env.example` for the complete list with descriptions. Key variables:

| Variable | Required | Default | Description |
|---|---|---|---|
| `DATABASE_URL` | Yes | — | PostgreSQL connection string |
| `JWT_SECRET` | Yes | — | JWT signing secret |
| `GROQ_API_KEY` | Yes | — | Groq LLM provider API key |
| `LLM_DEFAULT_PROVIDER` | No | `groq` | Default LLM provider |
| `LLM_DEFAULT_MODEL` | No | `llama-3.3-70b-versatile` | Default model ID |
| `LLM_TIMEOUT_MS` | No | `30000` | LLM request timeout |
| `LLM_RPM_LIMIT` | No | `30` | Requests per minute per user |
| `LLM_DAILY_TOKEN_BUDGET` | No | `100000` | Daily token limit per user |
| `MASTERY_HALF_LIFE_DAYS` | No | `21` | Knowledge decay half-life |
| `DATABASE_POOL_SIZE` | No | `20` | Prisma connection pool size |
| `FEATURE_ECOSYNC` | No | `true` | Enable EcoSync pipeline |
| `FEATURE_TEACHER_DEPTH` | No | `true` | Enable Teacher Depth evaluation |

---

## 8. Key API Endpoints

| Endpoint | Method | Description |
|---|---|---|
| `/api/teacher-depth/analyze` | POST | Analyze teacher audio/transcript |
| `/api/teacher-depth/sessions` | POST | Async analysis (returns 202 + job ID) |
| `/api/teacher-depth/history/:teacherId` | GET | Teacher historical evaluations |
| `/api/teacher-depth/dispute` | POST | Dispute a dimension score |
| `/api/ecosync/curriculum/generate` | POST | Generate curriculum with MCQs |
| `/api/ecosync/student/mastery` | GET | Get student mastery state |
| `/api/ecosync/student/events` | POST | Record a learning event |
| `/api/jobs/:id` | GET | Poll async job status |
| `/api/jobs/:id/stream` | GET | SSE stream of job progress |
| `/api/me/data-export` | GET | GDPR data export |
| `/api/me/data` | DELETE | GDPR data deletion |
| `/api/me/consent` | POST | GDPR consent management |

