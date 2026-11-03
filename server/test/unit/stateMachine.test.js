/**
 * server/test/unit/stateMachine.test.js
 *
 * Unit & Exhaustive Property Tests for 9-State Lifecycle State Machine (Task 1.2)
 */

'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fc = require('fast-check');
const { KNOWLEDGE_STATES, deriveKnowledgeState } = require('../../services/mastery/stateMachine');

describe('9-State Lifecycle State Machine Tests', () => {

    test('State 1: NOT_STARTED when n == 0', () => {
        const res = deriveKnowledgeState({ n: 0, score: 50 });
        assert.strictEqual(res.state, KNOWLEDGE_STATES.NOT_STARTED);
    });

    test('State 2: INTRODUCED when n == 1', () => {
        const res = deriveKnowledgeState({ n: 1, score: 58 });
        assert.strictEqual(res.state, KNOWLEDGE_STATES.INTRODUCED);
    });

    test('State 3: PRACTICING when activeRemediation is true', () => {
        const res = deriveKnowledgeState({ n: 4, score: 40, activeRemediation: true });
        assert.strictEqual(res.state, KNOWLEDGE_STATES.PRACTICING);
    });

    test('State 4: PREREQUISITE_GAP when n >= 3, misconceptions >= 1, score < 60', () => {
        const res = deriveKnowledgeState({
            n: 4,
            score: 52,
            activeRemediation: false,
            confirmedMisconceptions: 2
        });
        assert.strictEqual(res.state, KNOWLEDGE_STATES.PREREQUISITE_GAP);
        assert.strictEqual(res.studentPrerequisiteGap, true);
    });

    test('State 5: REQUIRES_REVIEW when n >= 5, hist >= 70, recent < 45', () => {
        const res = deriveKnowledgeState({
            n: 6,
            score: 65,
            historicalAccuracy: 80,
            recentAccuracy: 40
        });
        assert.strictEqual(res.state, KNOWLEDGE_STATES.REQUIRES_REVIEW);
    });

    test('State 6: MASTERED when score >= 85, n >= 5, distinctSources >= 2', () => {
        const res = deriveKnowledgeState({
            n: 6,
            score: 90,
            distinctSources: 2,
            historicalAccuracy: 90,
            recentAccuracy: 100
        });
        assert.strictEqual(res.state, KNOWLEDGE_STATES.MASTERED);
    });

    test('State 7: PROFICIENT when score >= 70 (single source or lower n)', () => {
        const res = deriveKnowledgeState({
            n: 4,
            score: 75,
            distinctSources: 1
        });
        assert.strictEqual(res.state, KNOWLEDGE_STATES.PROFICIENT);
    });

    test('State 8: DEVELOPING when score >= 55', () => {
        const res = deriveKnowledgeState({
            n: 3,
            score: 58
        });
        assert.strictEqual(res.state, KNOWLEDGE_STATES.DEVELOPING);
    });

    test('State 9: LEARNING otherwise', () => {
        const res = deriveKnowledgeState({
            n: 3,
            score: 45,
            confirmedMisconceptions: 0
        });
        assert.strictEqual(res.state, KNOWLEDGE_STATES.LEARNING);
    });

    test('Data model separation: studentPrerequisiteGap vs teacherCoverageGap', () => {
        const res = deriveKnowledgeState({
            n: 5,
            score: 50,
            confirmedMisconceptions: 1,
            studentPrerequisiteGap: true,
            teacherCoverageGap: true
        });
        assert.strictEqual(res.studentPrerequisiteGap, true);
        assert.strictEqual(res.teacherCoverageGap, true);
    });

    test('Property Test: Every possible input combination maps to EXACTLY ONE valid state', () => {
        const allStates = new Set(Object.values(KNOWLEDGE_STATES));
        assert.strictEqual(allStates.size, 9, 'Must have exactly 9 states');

        fc.assert(
            fc.property(
                fc.record({
                    n: fc.integer({ min: 0, max: 200 }),
                    score: fc.integer({ min: 0, max: 100 }),
                    activeRemediation: fc.boolean(),
                    confirmedMisconceptions: fc.integer({ min: 0, max: 10 }),
                    historicalAccuracy: fc.integer({ min: 0, max: 100 }),
                    recentAccuracy: fc.integer({ min: 0, max: 100 }),
                    distinctSources: fc.integer({ min: 1, max: 5 }),
                    studentPrerequisiteGap: fc.boolean(),
                    teacherCoverageGap: fc.boolean()
                }),
                (input) => {
                    const res = deriveKnowledgeState(input);
                    return (
                        res &&
                        typeof res.state === 'string' &&
                        allStates.has(res.state) &&
                        typeof res.reason === 'string'
                    );
                }
            ),
            { numRuns: 1000 }
        );
    });
});

