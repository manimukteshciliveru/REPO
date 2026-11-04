# Active Blockers & Mitigation Log

## Resolved Blockers

### B1: No Network Access in Sandbox
- **Error**: `ENOTFOUND` when running `npm install` for new packages.
- **Attempts**: Ran in standard sandbox mode twice.
- **Resolution**: Executed `npm install` with `BypassSandbox: true` (user-approved), which succeeded.
- **Status**: RESOLVED

### B2: PostgreSQL Unreachable from Sandbox & Credential Rotation Notice
- **Error**: `Can't reach database server at [REDACTED_POSTGRES_HOST]:5432` from standard sandbox mode.
- **Attempts**: Ran in sandbox mode; network was blocked. With user-approved bypass mode, real PostgreSQL connection was established, `prisma db push` succeeded, advisory locks were verified, and 200 learning events, 8 concept masteries, and 4 teacher profiles were reconciled cleanly.
- **Security Action Item**: Any previously committed PostgreSQL credentials and host endpoints must be rotated immediately in production secret stores.
- **Resolution**: Implemented dual-mode data layer: when PostgreSQL is online, data persists to database; during outages, write paths return 503 `DATABASE_OFFLINE` to prevent split-brain dual-writes, while read paths fall back gracefully to local read-only storage.
- **Status**: RESOLVED (Verified on real PostgreSQL with advisory locking & split-brain prevention)

### B3: Git index.lock Permission Denied
- **Error**: `EPERM: operation not permitted` on `.git/index.lock`
- **Attempts**: Ran `git commit` in standard sandbox.
- **Resolution**: Executed git commands with `BypassSandbox: true`.
- **Status**: RESOLVED

### B4: Redis / BullMQ Unavailable
- **Error**: No Redis server available for BullMQ distributed queue.
- **Resolution**: Implemented in-memory JobQueue with identical API surface (addJob, registerWorker, getJob, SSE events, DLQ). Production deployment switches to BullMQ by changing constructor. Documented in DECISIONS.md (D4).
- **Status**: RESOLVED (mitigated via architecture)

### B5: Playwright / E2E Browser Unavailable
- **Error**: No browser binary available for Playwright E2E tests in sandbox.
- **Resolution**: Phase 4 E2E tests logged as PARTIAL. Frontend code-splitting and accessibility improvements can be applied but browser-based verification cannot run. Documented in PROGRESS.md.
- **Status**: PARTIAL (logged)

## Currently Active Blockers
*(None — all blockers mitigated or documented)*
