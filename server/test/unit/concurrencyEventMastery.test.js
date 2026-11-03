'use strict';

const assert = require('assert');
const learningEventRepo = require('../../repositories/learningEventRepo');
const masteryRepo = require('../../repositories/masteryRepo');
const { recomputeConcept } = require('../../services/mastery/masteryModel');
const { evaluateKnowledgeState } = require('../../services/mastery/stateMachine');

async function runConcurrencyTest() {
    console.log('=== Starting Concurrency & Event-Sourcing Integration Test ===');
    
    // Clear test store
    learningEventRepo.clearMemoryStore();
    masteryRepo.clearMemoryStore();

    const studentId = 'test_student_concurrency_200';
    const conceptId = 'polymorphism_virtual_methods';

    const TOTAL_EVENTS = 200;
    const baseTime = Date.now() - (TOTAL_EVENTS * 60000); // 1 minute intervals

    const eventsToInsert = [];
    for (let i = 0; i < TOTAL_EVENTS; i++) {
        const score = (i % 2 === 0) ? 80 + (i % 20) : 40 + (i % 30);
        eventsToInsert.push({
            id: `evt_conc_${i}_${Date.now()}_${Math.random().toString(36).slice(2)}`,
            studentId,
            conceptId,
            eventType: (i % 10 === 0) ? 'ASSIGNMENT' : ((i % 5 === 0) ? 'GAME_ROUND' : 'ATTEMPT'),
            score,
            maxScore: 100,
            difficulty: (i % 3 === 0) ? 'hard' : ((i % 2 === 0) ? 'medium' : 'easy'),
            source: (i % 10 === 0) ? 'assignment' : ((i % 5 === 0) ? 'game' : 'quiz'),
            timestamp: new Date(baseTime + (i * 60000)),
            metadata: { sequence: i }
        });
    }

    console.log(`[Concurrency] Dispatching ${TOTAL_EVENTS} concurrent event writes...`);
    const startWrite = Date.now();
    await Promise.all(eventsToInsert.map(ev => learningEventRepo.recordEvent(ev)));
    const writeDuration = Date.now() - startWrite;
    console.log(`[Concurrency] Completed ${TOTAL_EVENTS} concurrent writes in ${writeDuration}ms.`);

    // 1. Verify exact count
    const recordedEvents = await learningEventRepo.getEvents(studentId, conceptId);
    assert.strictEqual(recordedEvents.length, TOTAL_EVENTS, `Expected exactly ${TOTAL_EVENTS} events, got ${recordedEvents.length}`);
    console.log(`✓ Assertion passed: Event count matches exactly ${TOTAL_EVENTS}`);

    // 2. Perform Single-Threaded sequential replay
    const fixedNow = new Date(baseTime + (TOTAL_EVENTS * 60000) + 1000);
    const expectedMastery = recomputeConcept(recordedEvents, fixedNow);
    const expectedState = evaluateKnowledgeState({
        n: expectedMastery.n,
        score: expectedMastery.score,
        factors: expectedMastery.factors,
        confirmedMisconceptions: 0,
        activeRemediation: false,
        uniqueSourcesCount: new Set(recordedEvents.map(e => e.source)).size
    });

    // 3. Recompute and persist through repository layer
    const result = await masteryRepo.recomputeAndPersistMastery(studentId, conceptId, fixedNow);
    
    assert.strictEqual(result.mastery.score, expectedMastery.score, `Mastery score mismatch: stored ${result.mastery.score} vs replay ${expectedMastery.score}`);
    assert.strictEqual(result.lifecycle.state, expectedState.state, `Lifecycle state mismatch: stored ${result.lifecycle.state} vs replay ${expectedState.state}`);
    console.log(`✓ Assertion passed: Stored mastery score (${result.mastery.score}) and state (${result.lifecycle.state}) match single-threaded replay identically!`);

    // 4. Test 50 parallel optimistic locks / atomic version increments
    console.log(`[Concurrency] Dispatching 50 concurrent versioned upserts...`);
    const versionPromises = [];
    for (let j = 0; j < 50; j++) {
        versionPromises.push(masteryRepo.upsertMasteryWithLock(studentId, conceptId, {
            score: expectedMastery.score,
            status: expectedState.state,
            factors: expectedMastery.factors
        }));
    }
    await Promise.all(versionPromises);

    const finalRecord = await masteryRepo.getMastery(studentId, conceptId);
    // 1 (from initial recompute) + 50 (concurrent upserts) = version >= 51
    assert.ok(finalRecord.version >= 51, `Expected final version >= 51, got ${finalRecord.version}`);
    console.log(`✓ Assertion passed: 50 concurrent locks executed safely, final version is ${finalRecord.version}`);

    console.log('=== ALL CONCURRENCY INTEGRATION TESTS PASSED CLEANLY ===');
    return {
        eventsCount: recordedEvents.length,
        masteryScore: result.mastery.score,
        masteryState: result.lifecycle.state,
        finalVersion: finalRecord.version
    };
}

if (require.main === module) {
    runConcurrencyTest()
        .then(res => {
            console.log(JSON.stringify(res, null, 2));
            process.exit(0);
        })
        .catch(err => {
            console.error('CONCURRENCY TEST FAILED:', err);
            process.exit(1);
        });
}

module.exports = { runConcurrencyTest };

