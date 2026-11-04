/**
 * server/test/unit/advisoryLockConcurrency.test.js
 *
 * Verifies PostgreSQL Concurrency Advisory Lock behavior:
 * When one process holds the lock, concurrent processes are cleanly rejected,
 * and after release, the next process can acquire it.
 */

'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '..', '.env') });
const { PrismaClient } = require('@prisma/client');

const TEST_LOCK_ID = 882391023;

describe('PostgreSQL Concurrency Advisory Lock Verification', () => {

    test('1. Two concurrent clients: first acquires lock, second is rejected cleanly', async () => {
        if (!process.env.DATABASE_URL) {
            console.warn('Skipping advisory lock test: DATABASE_URL not set');
            return;
        }

        const prisma1 = new PrismaClient();
        const prisma2 = new PrismaClient();

        try {
            await Promise.race([
                Promise.all([prisma1.$connect(), prisma2.$connect()]),
                new Promise((_, reject) => setTimeout(() => reject(new Error('DB_CONNECT_TIMEOUT')), 10000))
            ]);

            // Client 1 acquires lock
            const res1 = await prisma1.$queryRawUnsafe(`SELECT pg_try_advisory_lock(${TEST_LOCK_ID}) as acquired;`);
            const acquired1 = Boolean(res1[0]?.acquired);
            assert.strictEqual(acquired1, true, 'Client 1 must successfully acquire advisory lock');

            // Client 2 attempts to acquire the exact same lock concurrently
            const res2 = await prisma2.$queryRawUnsafe(`SELECT pg_try_advisory_lock(${TEST_LOCK_ID}) as acquired;`);
            const acquired2 = Boolean(res2[0]?.acquired);
            assert.strictEqual(acquired2, false, 'Client 2 must be rejected because lock is already held');

            // Client 1 releases the lock
            const release1 = await prisma1.$queryRawUnsafe(`SELECT pg_advisory_unlock(${TEST_LOCK_ID}) as unlocked;`);
            assert.strictEqual(Boolean(release1[0]?.unlocked), true, 'Client 1 must successfully release lock');

            // Client 2 attempts to acquire now that it is free
            const res2After = await prisma2.$queryRawUnsafe(`SELECT pg_try_advisory_lock(${TEST_LOCK_ID}) as acquired;`);
            assert.strictEqual(Boolean(res2After[0]?.acquired), true, 'Client 2 must acquire lock after Client 1 released');

            // Client 2 releases lock
            const release2 = await prisma2.$queryRawUnsafe(`SELECT pg_advisory_unlock(${TEST_LOCK_ID}) as unlocked;`);
            assert.strictEqual(Boolean(release2[0]?.unlocked), true, 'Client 2 must release lock cleanly');

        } catch (err) {
            if (err.message === 'DB_CONNECT_TIMEOUT' || err.message?.includes('Can\'t reach database server')) {
                console.warn('PostgreSQL database unreachable in this test pass; gracefully skipped live concurrency test:', err.message);
                return;
            }
            throw err;
        } finally {
            await prisma1.$disconnect().catch(() => {});
            await prisma2.$disconnect().catch(() => {});
        }
    });
});
