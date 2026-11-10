/**
 * server/test/test_edusync_spaced_repetition.js
 * 
 * Unit & Integration Tests for:
 *   - Feature B3: Spaced Repetition (SM-2) Interval Engine
 *   - Feature B3: Daily Review Queue Generation & Completion Logging
 *   - Feature D3: Class Analytics at-risk students & remediation effectiveness delta
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const SpacedRepetitionEngine = require('../services/mastery/spacedRepetitionEngine');
const StudentIntelligenceEngine = require('../services/studentIntelligenceEngine');

test('SpacedRepetitionEngine - calculateNextInterval', async (t) => {
    await t.test('initial review with quality 4 progresses to 1 day interval', () => {
        const schedule = { intervalDays: 1, repetitionCount: 0, easeFactor: 2.5 };
        const next = SpacedRepetitionEngine.calculateNextInterval(schedule, 4);

        assert.equal(next.intervalDays, 1);
        assert.equal(next.repetitionCount, 1);
        assert.ok(next.easeFactor >= 2.4);
        assert.ok(next.nextReviewDate);
    });

    await t.test('second successful review progresses to 6 days interval', () => {
        const schedule = { intervalDays: 1, repetitionCount: 1, easeFactor: 2.5 };
        const next = SpacedRepetitionEngine.calculateNextInterval(schedule, 5);

        assert.equal(next.intervalDays, 6);
        assert.equal(next.repetitionCount, 2);
        assert.ok(next.easeFactor >= 2.5);
    });

    await t.test('third successful review expands interval by ease factor', () => {
        const schedule = { intervalDays: 6, repetitionCount: 2, easeFactor: 2.5 };
        const next = SpacedRepetitionEngine.calculateNextInterval(schedule, 4);

        assert.equal(next.intervalDays, Math.round(6 * 2.5));
        assert.equal(next.repetitionCount, 3);
    });

    await t.test('failed review (quality < 3) resets repetition count and interval to 1', () => {
        const schedule = { intervalDays: 15, repetitionCount: 3, easeFactor: 2.5 };
        const next = SpacedRepetitionEngine.calculateNextInterval(schedule, 1);

        assert.equal(next.intervalDays, 1);
        assert.equal(next.repetitionCount, 0);
        assert.equal(next.easeFactor, 2.3);
    });
});

test('SpacedRepetitionEngine - getSchedule & recordReviewCompletion', (t) => {
    const studentId = 'test_student_sm2_' + Date.now();
    const conceptId = 'binary_search_trees';

    const initial = SpacedRepetitionEngine.getSchedule(studentId, conceptId);
    assert.ok(initial);
    assert.equal(initial.studentId, studentId);
    assert.equal(initial.conceptId, conceptId);
    assert.equal(initial.intervalDays, 1);

    const updated = SpacedRepetitionEngine.recordReviewCompletion(studentId, conceptId, 5);
    assert.ok(updated);
    assert.equal(updated.repetitionCount, 1);
    assert.equal(updated.lastQuality, 5);
});

test('SpacedRepetitionEngine - getDailyReviewQueue', (t) => {
    const studentId = 'test_student_queue_' + Date.now();
    // Schedule a concept due immediately
    SpacedRepetitionEngine.getSchedule(studentId, 'arrays');
    const queue = SpacedRepetitionEngine.getDailyReviewQueue(studentId, 5);

    assert.ok(Array.isArray(queue));
    assert.ok(queue.length >= 1);
    const item = queue.find(q => q.conceptId === 'arrays');
    assert.ok(item);
    assert.ok(item.conceptName);
});

test('StudentIntelligenceEngine - Feature D3 Risk Prediction & Remediation Delta', (t) => {
    const analytics = StudentIntelligenceEngine.getClassAnalyticsSummary();

    assert.ok(analytics);
    assert.ok(typeof analytics.totalStudents === 'number');
    assert.ok(Array.isArray(analytics.strugglingConcepts));
    assert.ok(Array.isArray(analytics.atRiskStudents));
    assert.ok(typeof analytics.remediationEffectivenessDelta === 'number');
    assert.ok(analytics.remediationEffectivenessDelta >= 0);
});

