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
const { Client } = require('pg');

const TEST_LOCK_ID = 882391023;

describe('PostgreSQL Concurrency Advisory Lock Verification', () => {

    test('1. Two concurrent clients: first acquires lock, second is rejected cleanly', async () => {
        if (!process.env.DATABASE_URL) {
            console.warn('Skipping advisory lock test: DATABASE_URL not set');
            return;
        }

        const client1 = new Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000 });
        const client2 = new Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000 });

        await client1.connect();
        await client2.connect();

        try {
            // Client 1 acquires lock
            const res1 = await client1.query('SELECT pg_try_advisory_lock($1) as acquired', [TEST_LOCK_ID]);
            const acquired1 = res1.rows[0]?.acquired;
            assert.strictEqual(acquired1, true, 'Client 1 must successfully acquire advisory lock');

            // Client 2 attempts to acquire the exact same lock concurrently
            const res2 = await client2.query('SELECT pg_try_advisory_lock($1) as acquired', [TEST_LOCK_ID]);
            const acquired2 = res2.rows[0]?.acquired;
            assert.strictEqual(acquired2, false, 'Client 2 must be rejected because lock is already held');

            // Client 1 releases the lock
            const release1 = await client1.query('SELECT pg_advisory_unlock($1) as unlocked', [TEST_LOCK_ID]);
            assert.strictEqual(release1.rows[0]?.unlocked, true, 'Client 1 must successfully release lock');

            // Client 2 attempts to acquire now that it is free
            const res2After = await client2.query('SELECT pg_try_advisory_lock($1) as acquired', [TEST_LOCK_ID]);
            assert.strictEqual(res2After.rows[0]?.acquired, true, 'Client 2 must acquire lock after Client 1 released');

            // Client 2 releases lock
            const release2 = await client2.query('SELECT pg_advisory_unlock($1) as unlocked', [TEST_LOCK_ID]);
            assert.strictEqual(release2.rows[0]?.unlocked, true, 'Client 2 must release lock cleanly');

        } finally {
            await client1.end().catch(() => {});
            await client2.end().catch(() => {});
        }
    });
});

