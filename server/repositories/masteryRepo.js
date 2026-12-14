const fs = require('fs');
const path = require('path');
const prisma = require('../lib/prisma');
const { isDatabaseAvailable } = require('./dbStatus');
const learningEventRepo = require('./learningEventRepo');
const { recomputeConcept } = require('../services/mastery/masteryModel');
const { evaluateKnowledgeState } = require('../services/mastery/stateMachine');

const { migrateRepoFileSync } = require('./legacyMigration');

const LEGACY_FALLBACK_FILE = path.join(__dirname, '..', 'data', 'ecosync_concept_mastery.json');
const FALLBACK_FILE = path.join(__dirname, '..', 'data', 'edusync_concept_mastery.json');

// In-memory fallback map: key = `${studentId}:${conceptId}`
const memoryMastery = new Map();
// Simple async mutex for concurrent local execution
const mutexes = new Map();

async function acquireMutex(key) {
    while (mutexes.has(key)) {
        await mutexes.get(key);
    }
    let resolveLock;
    const lockPromise = new Promise(resolve => {
        resolveLock = resolve;
    });
    mutexes.set(key, lockPromise);
    return () => {
        mutexes.delete(key);
        resolveLock();
    };
}

function ensureFallbackLoaded() {
    if (memoryMastery.size > 0) return;
    migrateRepoFileSync(LEGACY_FALLBACK_FILE, FALLBACK_FILE);
    try {
        if (fs.existsSync(FALLBACK_FILE)) {
            const raw = fs.readFileSync(FALLBACK_FILE, 'utf8');
            const items = JSON.parse(raw || '[]');
            for (const item of items) {
                memoryMastery.set(`${item.studentId}:${item.conceptId}`, item);
            }
        }
    } catch (e) {}
}

function persistFallback() {
    try {
        const dir = path.dirname(FALLBACK_FILE);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        const items = Array.from(memoryMastery.values());
        fs.writeFileSync(FALLBACK_FILE, JSON.stringify(items, null, 2), 'utf8');
    } catch (e) {}
}

async function getMastery(studentId, conceptId) {
    const dbOk = await isDatabaseAvailable();
    if (dbOk) {
        try {
            return await prisma.conceptMastery.findUnique({
                where: {
                    studentId_conceptId: {
                        studentId: String(studentId),
                        conceptId: String(conceptId)
                    }
                }
            });
        } catch (dbErr) {
            // Fall through
        }
    }

    ensureFallbackLoaded();
    return memoryMastery.get(`${studentId}:${conceptId}`) || null;
}

async function getAllMasteryForStudent(studentId) {
    const dbOk = await isDatabaseAvailable();
    if (dbOk) {
        try {
            return await prisma.conceptMastery.findMany({
                where: { studentId: String(studentId) }
            });
        } catch (dbErr) {}
    }

    ensureFallbackLoaded();
    const result = [];
    for (const [key, val] of memoryMastery.entries()) {
        if (val.studentId === String(studentId)) {
            result.push(val);
        }
    }
    return result;
}

async function upsertMasteryWithLock(studentId, conceptId, masteryData) {
    const lockKey = `${studentId}:${conceptId}`;
    const release = await acquireMutex(lockKey);

    try {
        const dbOk = await isDatabaseAvailable();
        if (dbOk) {
            try {
                return await prisma.$transaction(async (tx) => {
                    // Postgres advisory lock scoped to this transaction
                    const lockId = Math.abs(
                        lockKey.split('').reduce((acc, char) => ((acc << 5) - acc) + char.charCodeAt(0), 0) | 0
                    );
                    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${lockId})`;

                    const existing = await tx.conceptMastery.findUnique({
                        where: {
                            studentId_conceptId: {
                                studentId: String(studentId),
                                conceptId: String(conceptId)
                            }
                        }
                    });

                    const newVersion = existing ? existing.version + 1 : 1;

                    return await tx.conceptMastery.upsert({
                        where: {
                            studentId_conceptId: {
                                studentId: String(studentId),
                                conceptId: String(conceptId)
                            }
                        },
                        update: {
                            score: masteryData.score,
                            status: masteryData.status,
                            factors: masteryData.factors,
                            version: newVersion,
                            lastUpdated: new Date()
                        },
                        create: {
                            studentId: String(studentId),
                            conceptId: String(conceptId),
                            score: masteryData.score,
                            status: masteryData.status,
                            factors: masteryData.factors,
                            version: 1,
                            lastUpdated: new Date()
                        }
                    });
                });
            } catch (err) {
                // Fall through to memory
            }
        }

        // In-memory atomic fallback
        ensureFallbackLoaded();
        const existing = memoryMastery.get(lockKey);
        const version = existing ? existing.version + 1 : 1;
        const entry = {
            id: existing ? existing.id : 'cm_' + Math.random().toString(36).slice(2),
            studentId: String(studentId),
            conceptId: String(conceptId),
            score: masteryData.score,
            status: masteryData.status,
            factors: masteryData.factors,
            version,
            lastUpdated: new Date().toISOString()
        };
        memoryMastery.set(lockKey, entry);
        persistFallback();
        return entry;
    } finally {
        release();
    }
}

async function recomputeAndPersistMastery(studentId, conceptId, now = new Date()) {
    // 1. Fetch all learning events for this concept
    const events = await learningEventRepo.getEvents(studentId, conceptId);

    // 2. Compute pure mastery using Task 1.1 model
    const masteryResult = recomputeConcept(events, now);

    // 3. Evaluate state lifecycle using Task 1.2 state machine
    const stateContext = {
        n: masteryResult.n,
        score: masteryResult.score,
        factors: masteryResult.factors,
        confirmedMisconceptions: events.filter(e => e.metadata && e.metadata.misconceptionConfirmed).length,
        activeRemediation: events.some(e => e.eventType === 'REMEDIATION' && (!e.metadata || !e.metadata.completed)),
        uniqueSourcesCount: new Set(events.map(e => e.source || 'unknown')).size
    };
    const lifecycleState = evaluateKnowledgeState(stateContext);

    // 4. Persist atomically
    const record = await upsertMasteryWithLock(studentId, conceptId, {
        score: masteryResult.score,
        status: lifecycleState.state,
        factors: {
            ...masteryResult.factors,
            effectiveWeights: masteryResult.effectiveWeights,
            contributions: masteryResult.contributions,
            n: masteryResult.n
        }
    });

    return {
        mastery: record,
        lifecycle: lifecycleState
    };
}

function clearMemoryStore() {
    memoryMastery.clear();
    try {
        if (fs.existsSync(FALLBACK_FILE)) fs.unlinkSync(FALLBACK_FILE);
    } catch (e) {}
}

module.exports = {
    getMastery,
    getAllMasteryForStudent,
    upsertMasteryWithLock,
    recomputeAndPersistMastery,
    clearMemoryStore
};

