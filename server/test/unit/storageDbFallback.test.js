/**
 * server/test/unit/storageDbFallback.test.js
 *
 * Verifies that file storage operates strictly as a READ-ONLY FALLBACK during DB outages:
 * 1. Write operations during a DB outage return 503 DATABASE_OFFLINE (no split-brain file writes)
 * 2. Read operations during a DB outage gracefully return data from the local read fallback
 * 3. Write operations when DB is online succeed cleanly
 */

'use strict';

const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const StudentIntelligenceEngine = require('../../services/studentIntelligenceEngine');

describe('Storage DB Fallback & Split-Brain Prevention Suite', () => {

    test('1. DB Outage during WRITE throws 503 DATABASE_OFFLINE (prevents split-brain)', async () => {
        // Enable simulated outage flag
        global.__SIMULATE_DB_OUTAGE__ = true;

        try {
            await StudentIntelligenceEngine.recordLearningEventAsync({
                studentId: 'STU_FAILOVER_TEST',
                concept: 'Binary Heaps',
                isCorrect: true,
                score: 100
            });
            assert.fail('Expected write to fail with 503 DATABASE_OFFLINE during simulated outage');
        } catch (err) {
            assert.strictEqual(err.code, 'DATABASE_OFFLINE');
            assert.strictEqual(err.statusCode, 503);
            assert.ok(err.message.includes('DATABASE_OFFLINE'));
        } finally {
            global.__SIMULATE_DB_OUTAGE__ = false;
        }
    });

    test('2. DB Outage during READ gracefully falls back to local read cache', async () => {
        // Seed local profile
        StudentIntelligenceEngine.recordLearningEvent({
            studentId: 'STU_READ_FALLBACK',
            studentName: 'Test Learner',
            concept: 'QuickSort Partitioning',
            isCorrect: true,
            score: 95
        });

        // Trigger simulated DB outage
        global.__SIMULATE_DB_OUTAGE__ = true;

        try {
            // Read must NOT fail with 503; it should transparently read from local fallback
            const profile = await StudentIntelligenceEngine.getStudentProfileAsync('STU_READ_FALLBACK');
            assert.ok(profile, 'Profile must be returned from local read fallback');
            assert.strictEqual(profile.studentId, 'STU_READ_FALLBACK');
            assert.ok(profile.concepts['QuickSort Partitioning']);
        } finally {
            global.__SIMULATE_DB_OUTAGE__ = false;
        }
    });

    test('3. DB Online during WRITE successfully records learning event', async () => {
        const result = await StudentIntelligenceEngine.recordLearningEventAsync({
            studentId: 'STU_ONLINE_TEST',
            concept: 'Dijkstra Shortest Path',
            isCorrect: true,
            score: 100
        });

        assert.ok(result);
        assert.strictEqual(result.concept, 'Dijkstra Shortest Path');
        assert.ok(result.masteryScore > 0);
    });
});

