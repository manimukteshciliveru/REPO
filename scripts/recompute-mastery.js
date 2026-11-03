/**
 * scripts/recompute-mastery.js
 * 
 * Replays all learning events through pure masteryModel.recomputeConcept and
 * compares with stored ConceptMastery records. Logs all discrepancies with root-cause diffs.
 */

'use strict';

const learningEventRepo = require('../server/repositories/learningEventRepo');
const masteryRepo = require('../server/repositories/masteryRepo');
const { recomputeConcept } = require('../server/services/mastery/masteryModel');
const { evaluateKnowledgeState } = require('../server/services/mastery/stateMachine');

async function recomputeAllMastery(options = {}) {
    const { dryRun = false, tolerance = 0.5 } = options;
    console.log(`[RecomputeMastery] Starting replay audit (dryRun=${dryRun}, tolerance=${tolerance})...`);

    // Fetch all events
    const allEvents = await learningEventRepo.getEvents('', '');
    
    // Group events by studentId:conceptId
    const groups = new Map();
    for (const ev of allEvents) {
        const key = `${ev.studentId}:::${ev.conceptId}`;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(ev);
    }

    console.log(`[RecomputeMastery] Found ${allEvents.length} events across ${groups.size} student-concept pairs.`);

    let matching = 0;
    let discrepancies = 0;
    const report = [];

    const now = new Date();

    for (const [key, events] of groups.entries()) {
        const [studentId, conceptId] = key.split(':::');
        const computed = recomputeConcept(events, now);
        const stored = await masteryRepo.getMastery(studentId, conceptId);

        const stateContext = {
            n: computed.n,
            score: computed.score,
            factors: computed.factors,
            confirmedMisconceptions: events.filter(e => e.metadata && e.metadata.misconceptionConfirmed).length,
            activeRemediation: events.some(e => e.eventType === 'REMEDIATION' && (!e.metadata || !e.metadata.completed)),
            uniqueSourcesCount: new Set(events.map(e => e.source || 'unknown')).size
        };
        const computedState = evaluateKnowledgeState(stateContext);

        if (!stored) {
            discrepancies++;
            report.push({
                studentId,
                conceptId,
                type: 'MISSING_IN_STORE',
                computedScore: computed.score,
                computedState: computedState.state
            });
            if (!dryRun) {
                await masteryRepo.recomputeAndPersistMastery(studentId, conceptId, now);
            }
            continue;
        }

        const scoreDiff = Math.abs(stored.score - computed.score);
        const statusDiff = stored.status !== computedState.state;

        if (scoreDiff > tolerance || statusDiff) {
            discrepancies++;
            report.push({
                studentId,
                conceptId,
                type: 'MISMATCH',
                storedScore: stored.score,
                computedScore: computed.score,
                scoreDiff,
                storedStatus: stored.status,
                computedStatus: computedState.state
            });
            if (!dryRun) {
                await masteryRepo.recomputeAndPersistMastery(studentId, conceptId, now);
            }
        } else {
            matching++;
        }
    }

    console.log(`[RecomputeMastery] Completed: ${matching} matching, ${discrepancies} discrepancies.`);
    return {
        totalPairs: groups.size,
        matching,
        discrepancies,
        report
    };
}

if (require.main === module) {
    recomputeAllMastery({ dryRun: false })
        .then(res => {
            console.log(JSON.stringify(res, null, 2));
            process.exit(0);
        })
        .catch(err => {
            console.error(err);
            process.exit(1);
        });
}

module.exports = { recomputeAllMastery };

