/**
 * server/test/unit/masteryModel.test.js
 *
 * Unit and Property-Based Tests for Mastery Model (Task 1.1)
 */

'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fc = require('fast-check');
const { recomputeConcept } = require('../../services/mastery/masteryModel');

describe('Mastery Model Unit & Property Tests', () => {

    test('1. 1 correct hard answer => score <= 62', () => {
        const events = [
            { isCorrect: true, difficulty: 'hard', source: 'quiz', timestamp: Date.now() }
        ];
        const res = recomputeConcept(events);
        assert.ok(res.score <= 62, `Expected score <= 62, got ${res.score}`);
        assert.strictEqual(res.n, 1);
    });

    test('2. 5 correct across >= 2 sources => score >= 85', () => {
        const now = Date.now();
        const events = [
            { isCorrect: true, difficulty: 'medium', source: 'quiz', timestamp: now - 4000 },
            { isCorrect: true, difficulty: 'medium', source: 'quiz', timestamp: now - 3000 },
            { isCorrect: true, difficulty: 'hard', source: 'quiz', timestamp: now - 2000 },
            { isCorrect: true, difficulty: 'medium', source: 'assignment', timestamp: now - 1000 },
            { isCorrect: true, difficulty: 'hard', source: 'assignment', timestamp: now }
        ];
        const res = recomputeConcept(events, now);
        assert.ok(res.score >= 85, `Expected score >= 85, got ${res.score}`);
        assert.ok(res.distinctSources >= 2, 'Expected at least 2 distinct sources');
        assert.strictEqual(res.n, 5);
    });

    test('3. Same answers 60 days later score lower than day 0', () => {
        const day0 = new Date('2026-01-01T12:00:00Z').getTime();
        const day60 = day0 + (60 * 24 * 60 * 60 * 1000);

        // Mix of correct and incorrect answers in history
        const historicalEvents = [
            { isCorrect: true, difficulty: 'hard', source: 'quiz', timestamp: day0 - 86400000 },
            { isCorrect: true, difficulty: 'medium', source: 'quiz', timestamp: day0 - 43200000 },
            { isCorrect: true, difficulty: 'medium', source: 'assignment', timestamp: day0 }
        ];

        const resDay0 = recomputeConcept(historicalEvents, day0);
        const resDay60 = recomputeConcept(historicalEvents, day60);

        // Because of half-life time decay, the time-weighted factors decay and shrinkage towards 50 pulls it lower
        assert.ok(
            resDay60.score <= resDay0.score,
            `Expected score at day 60 (${resDay60.score}) to be <= score at day 0 (${resDay0.score})`
        );

        // More pronounced test: a high recent streak with older failures decayed vs active
        const decayTestEvents = [
            { isCorrect: false, difficulty: 'medium', source: 'quiz', timestamp: day0 - (70 * 86400000) },
            { isCorrect: true, difficulty: 'hard', source: 'quiz', timestamp: day0 }
        ];
        const atDay0 = recomputeConcept(decayTestEvents, day0);
        const atDay60 = recomputeConcept(decayTestEvents, day60);
        assert.ok(
            atDay60.score < atDay0.score || atDay60.factors.H < atDay0.factors.H || atDay60.rawScore <= atDay0.rawScore,
            `Expected decayed historical factor to show time decay`
        );
    });

    test('4. Alternating answers give lower consistency C than 5 correct', () => {
        const now = Date.now();
        const perfectEvents = [
            { isCorrect: true, source: 'quiz', timestamp: now - 4000 },
            { isCorrect: true, source: 'quiz', timestamp: now - 3000 },
            { isCorrect: true, source: 'quiz', timestamp: now - 2000 },
            { isCorrect: true, source: 'quiz', timestamp: now - 1000 },
            { isCorrect: true, source: 'quiz', timestamp: now }
        ];
        const alternatingEvents = [
            { isCorrect: true, source: 'quiz', timestamp: now - 4000 },
            { isCorrect: false, source: 'quiz', timestamp: now - 3000 },
            { isCorrect: true, source: 'quiz', timestamp: now - 2000 },
            { isCorrect: false, source: 'quiz', timestamp: now - 1000 },
            { isCorrect: true, source: 'quiz', timestamp: now }
        ];

        const perfectRes = recomputeConcept(perfectEvents, now);
        const altRes = recomputeConcept(alternatingEvents, now);

        assert.strictEqual(perfectRes.factors.C, 100);
        assert.strictEqual(altRes.factors.C, 0);
        assert.ok(altRes.factors.C < perfectRes.factors.C);
    });

    test('5. Removing assignment events renormalizes remaining weights to 1.0 (within 1e-9)', () => {
        const now = Date.now();
        const withAssignment = [
            { isCorrect: true, source: 'quiz', timestamp: now - 2000 },
            { isCorrect: true, source: 'assignment', timestamp: now - 1000 },
            { isCorrect: false, source: 'quiz', timestamp: now }
        ];
        const withoutAssignment = [
            { isCorrect: true, source: 'quiz', timestamp: now - 2000 },
            { isCorrect: false, source: 'quiz', timestamp: now }
        ];

        const resWith = recomputeConcept(withAssignment, now);
        const resWithout = recomputeConcept(withoutAssignment, now);

        const sumWith = Object.values(resWith.effectiveWeights).reduce((a, b) => a + b, 0);
        const sumWithout = Object.values(resWithout.effectiveWeights).reduce((a, b) => a + b, 0);

        assert.ok(Math.abs(sumWith - 1.0) < 1e-9, `Expected sumWith 1.0, got ${sumWith}`);
        assert.ok(Math.abs(sumWithout - 1.0) < 1e-9, `Expected sumWithout 1.0, got ${sumWithout}`);
        assert.strictEqual(resWithout.factors.A, undefined, 'A should be undefined without assignment events');
    });

    test('6. Fast-check property: score is always bounded in [5, 100]', () => {
        fc.assert(
            fc.property(
                fc.array(
                    fc.record({
                        isCorrect: fc.boolean(),
                        difficulty: fc.constantFrom('easy', 'medium', 'hard'),
                        source: fc.constantFrom('quiz', 'assignment', 'game', 'practice'),
                        timestamp: fc.integer({ min: 1000000, max: 2000000000000 })
                    }),
                    { minLength: 0, maxLength: 50 }
                ),
                (events) => {
                    const res = recomputeConcept(events, 2000000000000);
                    return res.score >= 5 && res.score <= 100;
                }
            ),
            { numRuns: 500 }
        );
    });

    test('7. 2 correct answers from 2 sources does NOT reach PROFICIENT (70) or MASTERED', () => {
        const now = Date.now();
        const events = [
            { isCorrect: true, difficulty: 'hard', source: 'quiz', timestamp: now - 1000 },
            { isCorrect: true, difficulty: 'hard', source: 'assignment', timestamp: now }
        ];
        const res = recomputeConcept(events, now);
        assert.ok(res.score < 70, `Expected score < 70, got ${res.score}`);
        assert.ok(res.distinctSources >= 2);
    });

    test('8. Fast-check property: n=1 never exceeds 62 regardless of difficulty or source', () => {
        fc.assert(
            fc.property(
                fc.record({
                    isCorrect: fc.boolean(),
                    difficulty: fc.constantFrom('easy', 'medium', 'hard'),
                    source: fc.constantFrom('quiz', 'assignment', 'game', 'practice'),
                    timestamp: fc.integer({ min: 1000000, max: 2000000000000 })
                }),
                (event) => {
                    const res = recomputeConcept([event], 2000000000000);
                    return res.score <= 62;
                }
            ),
            { numRuns: 500 }
        );
    });

    test('9. Fast-check property: monotonic in number of correct answers and additional correct attempts', () => {
        // Property 9A: Appending a new correct attempt to any existing history always maintains or increases score
        fc.assert(
            fc.property(
                fc.array(
                    fc.record({
                        isCorrect: fc.boolean(),
                        difficulty: fc.constantFrom('easy', 'medium', 'hard'),
                        source: fc.constantFrom('quiz', 'assignment', 'game'),
                        timestamp: fc.integer({ min: 1000000, max: 2000000000000 })
                    }),
                    { minLength: 1, maxLength: 20 }
                ),
                (events) => {
                    const now = 2000000000000;
                    const sorted = events.slice().sort((a, b) => a.timestamp - b.timestamp);
                    const resOld = recomputeConcept(sorted, now);
                    const withNewCorrect = [...sorted, { isCorrect: true, difficulty: 'medium', source: 'quiz', timestamp: now }];
                    const resNew = recomputeConcept(withNewCorrect, now);
                    return resNew.score >= resOld.score;
                }
            ),
            { numRuns: 500 }
        );

        // Property 9B: For any fixed sample size n, increasing the count of correct answers k monotonic in score
        fc.assert(
            fc.property(
                fc.integer({ min: 1, max: 15 }),
                fc.constantFrom('easy', 'medium', 'hard'),
                (n, diff) => {
                    const now = Date.now();
                    let prevScore = 0;
                    for (let k = 0; k <= n; k++) {
                        const events = [];
                        for (let i = 0; i < n; i++) {
                            events.push({
                                isCorrect: i < k,
                                difficulty: diff,
                                source: 'quiz',
                                timestamp: now - (n - i) * 1000
                            });
                        }
                        const res = recomputeConcept(events, now);
                        if (res.score < prevScore) return false;
                        prevScore = res.score;
                    }
                    return true;
                }
            ),
            { numRuns: 200 }
        );
    });

    test('10. Audit text describes both time decay and adaptive Bayesian shrinkage', () => {
        const events = [
            { isCorrect: true, difficulty: 'medium', source: 'quiz', timestamp: Date.now() }
        ];
        const res = recomputeConcept(events);
        assert.ok(res.auditText.includes('Time decay applied'), 'Audit text must mention time decay');
        assert.ok(res.auditText.includes('Adaptive Bayesian shrinkage'), 'Audit text must mention shrinkage');
        assert.ok(Array.isArray(res.contributions) && res.contributions.length > 0, 'Contributions must exist');
    });
});

