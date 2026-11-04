# API Reference

> Status: production-candidate, hardened.  
> Request/response shapes are contractually tested in `server/test/unit/legacyContract.test.js`.  
> New fields are **additive only** — backward compatibility is preserved.

## Authentication

All routes except `/api/auth/*` and `/api/healthz` require a JWT Bearer token:
```
Authorization: Bearer <token>
```

Roles: `student`, `teacher`, `admin`.

---

## Health & Observability

### GET /api/healthz
Liveness probe. No auth required.
**Response 200:**
```json
{ "status": "ok", "ts": "2026-11-04T13:00:00.000Z" }
```

### GET /api/readyz
Readiness probe. Returns 503 if DB offline.
**Response 200/503:**
```json
{ "status": "ready" | "not_ready", "db": "ok" | "offline" }
```

### GET /api/metrics
Prometheus metrics endpoint (plain text).

---

## Auth

### POST /api/auth/login
**Body:** `{ email: string, password: string }`  
**Response 200:** `{ token: string, user: { id, name, email, role } }`

### POST /api/auth/register
**Body:** `{ name: string, email: string, password: string, role: 'student'|'teacher' }`  
**Response 201:** `{ token: string, user: { id, name, email, role } }`

---

## Student Intelligence (EduSync)

### GET /api/student-intelligence/profile
Auth: student (own profile) or teacher/admin (any).  
**Response 200:**
```json
{
  "studentId": "string",
  "concepts": {
    "<conceptId>": {
      "score": 72,
      "status": "PRACTICING",
      "n": 5,
      "factors": { "R": 80, "H": 70, "D": 65 },
      "effectiveWeights": { "R": 0.35, "H": 0.25, "D": 0.17 },
      "contributions": [{ "factor": "R", "value": 80, "weight": 0.35, "points": 28 }],
      "auditText": "string"
    }
  },
  "storage": "postgres" | "file",
  "fallback": false
}
```

### POST /api/student-intelligence/event
Auth: student.  
**Body:** `{ conceptId: string, correct: boolean, difficulty: 'easy'|'medium'|'hard', source: 'assignment'|'game'|'quiz', timestamp?: string }`  
**Response 201:** `{ ok: true, masteryScore: number }`  
**Response 503:** `{ error: "DATABASE_OFFLINE" }` (during DB outage)

### POST /api/student-intelligence/recommend
Auth: student.  
**Body:** `{ conceptId: string, preferredMethod?: string }`  
**Response 200:** `{ recommendation: string, method: string }`

---

## Teacher Depth Analysis (EcoSync)

### POST /api/teacher-depth/analyze
Auth: teacher.  
**Body (multipart/form-data or JSON):**  
`{ transcript: string, subject?: string, topic?: string }`  
**Response 200:**
```json
{
  "session_id": "string",
  "depth_score": 74,
  "assessment_type": "formative",
  "evidence_verified": true,
  "disagreement": false,
  "score_range": 0,
  "reliability": { "n_runs": 1, "mean": 74, "std": 0 },
  "dimensions": { "conceptual": 80, "procedural": 70, "...": "..." },
  "audit_trail": "string"
}
```

### GET /api/teacher-depth/sessions
Auth: teacher (own sessions only).  
**Response 200:** `{ sessions: [{ id, createdAt, depth_score, topic }] }`

### GET /api/teacher-depth/sessions/:id
Auth: teacher (own sessions only).  
**Response 200:** Full session object (same shape as analyze response).

### POST /api/teacher-depth/sessions/:id/dispute
Auth: teacher.  
**Body:** `{ reason?: string }`  
**Response 200:** `{ ok: true, disputeId: string, status: "pending_review" }`

---

## Data Rights

### GET /api/user-data-rights/export
Auth: student (own data only).  
**Response 200:** `{ profile: {...}, events: [...], mastery: {...} }`

### DELETE /api/user-data-rights/delete
Auth: student.  
**Response 200:** `{ ok: true, deleted: { events: number, mastery: number } }`

### POST /api/user-data-rights/consent
Auth: student.  
**Body:** `{ consentFineTuning: boolean }`  
**Response 200:** `{ ok: true, consent: boolean }`

---

## Backward Compatibility

The following legacy endpoints are contractually tested and must not change response shape:

| Endpoint | Contract test |
|----------|---------------|
| POST /api/auth/login | `legacyContract.test.js` LC-01 |
| GET /api/student-intelligence/profile | `legacyContract.test.js` LC-02 |
| POST /api/student-intelligence/event | `legacyContract.test.js` LC-03 |
| POST /api/student-intelligence/recommend | `legacyContract.test.js` LC-04 |
| POST /api/teacher-depth/analyze | `legacyContract.test.js` LC-05 |
| GET /api/teacher-depth/sessions | `legacyContract.test.js` LC-06 |
| GET /api/teacher-depth/sessions/:id | `legacyContract.test.js` LC-07 |
| GET /api/user-data-rights/export | `legacyContract.test.js` LC-08 |
| DELETE /api/user-data-rights/delete | `legacyContract.test.js` LC-09 |
| GET /api/healthz | `legacyContract.test.js` LC-10 |

New fields added to these responses are additive only.
