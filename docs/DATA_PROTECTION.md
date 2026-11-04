# Data Protection & Privacy

> Status: production-candidate, hardened — verification status per implementation.

## Overview

EduSync/EcoSync handles student academic data subject to FERPA (US) and PDPB/IT Act considerations (India). This document describes the data protection architecture.

## Data Classification

| Category | Examples | Sensitivity |
|----------|----------|-------------|
| PII — Direct | Name, email, phone (+91 format) | High |
| PII — Quasi | Roll numbers (21BCE1042, 1MS19CS042, JNTU/VTU formats), institution | Medium-High |
| Academic records | Quiz scores, mastery scores, learning events | High (FERPA) |
| Interaction data | Transcript text, doubt queries | Medium |
| Fine-tuning logs | Scrubbed prompt/completion pairs | Low (scrubbed) |

## PII Scrubbing Pipeline

All student input passes through `server/services/privacy/scrub.js` before reaching any external LLM call:

```
Raw input
   ↓
scrub(text)                    ← regex-based entity detection
   ↓
Placeholder text               ← [NAME_1], [PHONE_1], [EMAIL_1], [ROLL_1]
   ↓
LLM Gateway                    ← gateway.js enforces scrub via spy-able function
   ↓
LLM response
   ↓
remap(response, placeholders)  ← restore originals for display
```

**Supported PII patterns:**
- Indian names (common surname dictionary)
- Indian mobile numbers (`+91` / `91` prefix, 10-digit)
- Email addresses
- Roll numbers: `21BCE1042`, `1MS19CS042`, JNTU/VTU format `19A51A0101`

**Verification:** `server/test/unit/piiAndGatewaySpy.test.js` asserts the scrub gateway spy intercepts every LLM call path.

## Consent Gating

Fine-tuning log records are only appended when `user.consentFineTuning === true`:

```javascript
// server/services/studentIntelligenceEngine.js
appendFineTuningRecord(userId, entry) {
  if (!this.getUserConsent(userId)) return; // gated
  // ... write to scrubbed fine-tuning store
}
```

## Audit Logging

Teacher and admin reads of student profiles generate audit log entries:

- **Trigger:** `GET /api/student-intelligence/:studentId/profile` by role `teacher` or `admin`
- **Log entry fields:** `{type:'audit', actorId, actorRole, studentId, action:'profile_read', timestamp}`
- **Storage:** Appended to `server/storage/audit_log.jsonl`
- **Test:** `server/test/unit/dataRightsAndAudit.test.js`

## Data Rights (GDPR-aligned)

| Right | Endpoint | Implementation |
|-------|----------|----------------|
| Export | `GET /api/user-data-rights/export` | Returns all student data as JSON |
| Erasure | `DELETE /api/user-data-rights/delete` | Removes profile, events, mastery from DB and file storage |
| Consent update | `POST /api/user-data-rights/consent` | Updates fine-tuning consent flag |

**Verification:** `server/test/unit/dataRightsAndAudit.test.js` — 4/4 pass (mock, no real DB in unit tests).

## Security Controls

| Control | Implementation | Test |
|---------|----------------|------|
| Rate limiting | `express-rate-limit` on LLM routes | `securityAndPrivacy.test.js` |
| Token budget | Daily budget per user in `gateway.js` | `securityAndPrivacy.test.js` |
| Guest tokens | Signed httpOnly anonymous token | `securityAndPrivacy.test.js` |
| Injection blocking | Zod schema validation + output validator | `injectionCorpus.test.js` (32 payloads) |
| Auth/RBAC | JWT middleware, role-based route guards | `authAndRbac.test.js` |

## Credential Rotation

> ⚠ The PostgreSQL credentials in `server/.env` must be rotated before production deployment. They are NOT committed to git (`.env` is in `.gitignore`).

Rotate credentials in Supabase dashboard → Settings → Database → Reset Password.
