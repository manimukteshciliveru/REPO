# JSON-to-PostgreSQL Migration Guide

> Status: production-candidate, hardened.  
> Migration verified on real Supabase PostgreSQL: 200 events, 8 masteries, 4 teacher profiles.  
> See: `docs/verification/json-to-postgres-migration.txt`

## Overview

EduSync stores data in two layers:
1. **File layer**: JSON/JSONL files in `server/storage/` and `server/data/` (always present)
2. **PostgreSQL layer**: Supabase/Postgres via Prisma (optional, toggled by `STORAGE_MODE=postgres`)

The migration script copies all file-layer data to PostgreSQL without deleting file-layer data, so rollback is safe.

## Prerequisites

```bash
# 1. Set DATABASE_URL in server/.env
DATABASE_URL=postgresql://postgres:PASSWORD@HOST:5432/postgres

# 2. Push Prisma schema
node server/scripts/run-prisma-push.js
# Expected: "Your database is now in sync with your Prisma schema"
```

## Running the Migration

```bash
node server/scripts/migrate-json-to-postgres.js
```

The script:
1. Acquires PostgreSQL advisory lock `882391023` via `pg_try_advisory_lock()` — only one process can migrate at a time
2. Reads `server/storage/student_intelligence/learning_events.jsonl` → inserts into `LearningEvent` table (skipDuplicates)
3. Reads `server/data/ecosync_concept_mastery.json` → inserts into `ConceptMastery` table (skipDuplicates)
4. Reads `server/data/teacher_profiles.json` (if exists) → inserts into `TeacherProfile` table (skipDuplicates)
5. Releases advisory lock
6. Prints summary: `{ eventsInserted, masteriesInserted, profilesInserted }`

## Outbox Replay

If the server was running in `STORAGE_MODE=file` during a DB outage, writes went to files only. After DB recovery:
1. Run `node server/scripts/migrate-json-to-postgres.js` again — `skipDuplicates: true` makes it idempotent
2. The script uses `createdAt` timestamps to avoid re-importing already-synced rows

## Rollback: Revert to File-Only Mode

1. Set `STORAGE_MODE=file` in `server/.env`
2. Restart server — reads continue from JSON files
3. No data loss: file layer was never deleted

## Advisory Lock Details

The advisory lock prevents concurrent migrations:
```javascript
// Uses Prisma queryRawUnsafe to avoid connection conflicts
const [lock] = await prisma.$queryRawUnsafe(
  'SELECT pg_try_advisory_lock($1) AS acquired', 882391023n
);
if (!lock.acquired) throw new Error('Migration already running');
```

Verified in: `server/test/unit/advisoryLockConcurrency.test.js`

## Schema Sync

```bash
# Check schema drift
npx --prefix server prisma db push --dry-run

# Apply schema changes
node server/scripts/run-prisma-push.js
```

## Verification

After migration, run:
```bash
node -e "
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
Promise.all([
  p.learningEvent.count(),
  p.conceptMastery.count(),
]).then(([ev, ma]) => console.log({events: ev, masteries: ma})).finally(() => p.\$disconnect());
"
```

Expected output:
```
{ events: 200, masteries: 8 }
```
