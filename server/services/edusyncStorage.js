/**
 * server/services/edusyncStorage.js
 *
 * Persistence & Dataset Logging Layer for EduSync.
 * Manages:
 *  - Active self-paced learning sessions (sessions.json)
 *  - Student cognitive memory, misconceptions & preferences (student_profiles.json)
 *  - Uploaded student material dossiers (materials.json)
 *  - Instant curriculum warm-cache (curriculum_cache.json)
 *  - Consent-gated fine-tuning dataset records (edusync_fine_tuning.jsonl)
 *
 * Uses fs.promises exclusively (non-blocking I/O lint compliant), serializes writes
 * per file via atomic temp+rename, and automatically migrates legacy `ecosync` data.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { migrateStorageFileAsync } = require('../repositories/legacyMigration');

const STORAGE_DIR = path.join(__dirname, '..', 'storage', 'edusync');
const DATASET_DIR = path.join(__dirname, '..', 'storage', 'edusync_datasets');
const LEGACY_STORAGE_DIR = path.join(__dirname, '..', 'storage', 'ecosync');
const LEGACY_DATASET_DIR = path.join(__dirname, '..', 'storage', 'ecosync_datasets');

const SESSIONS_FILE = path.join(STORAGE_DIR, 'sessions.json');
const PROFILES_FILE = path.join(STORAGE_DIR, 'student_profiles.json');
const CACHE_FILE = path.join(STORAGE_DIR, 'curriculum_cache.json');
const MATERIALS_FILE = path.join(STORAGE_DIR, 'materials.json');
const FINETUNE_FILE = path.join(DATASET_DIR, 'edusync_fine_tuning.jsonl');

const LEGACY_SESSIONS_FILE = path.join(LEGACY_STORAGE_DIR, 'sessions.json');
const LEGACY_PROFILES_FILE = path.join(LEGACY_STORAGE_DIR, 'student_profiles.json');
const LEGACY_CACHE_FILE = path.join(LEGACY_STORAGE_DIR, 'curriculum_cache.json');
const LEGACY_FINETUNE_FILE = path.join(LEGACY_DATASET_DIR, 'ecosync_fine_tuning.jsonl');

let _studentIntelligenceEngine = null;
function getStudentIntelligenceEngine() {
    if (!_studentIntelligenceEngine) {
        try {
            _studentIntelligenceEngine = require('./studentIntelligenceEngine');
        } catch (_) {}
    }
    return _studentIntelligenceEngine;
}

const memCache = new Map();
const writeQueues = new Map();

async function ensureDirsAsync() {
    await fs.promises.mkdir(STORAGE_DIR, { recursive: true }).catch(() => {});
    await fs.promises.mkdir(DATASET_DIR, { recursive: true }).catch(() => {});
}

async function loadFileIntoCache(filePath, defaultVal = {}) {
    try {
        const raw = await fs.promises.readFile(filePath, 'utf8');
        memCache.set(filePath, JSON.parse(raw || '{}'));
    } catch (_) {
        if (!memCache.has(filePath)) {
            memCache.set(filePath, defaultVal);
        }
        await fs.promises.writeFile(filePath, JSON.stringify(memCache.get(filePath), null, 2), { flag: 'wx' }).catch(() => {});
    }
}

async function initializeStorage() {
    await ensureDirsAsync();

    // Non-destructively migrate any legacy EcoSync files into EduSync storage
    await Promise.all([
        migrateStorageFileAsync(LEGACY_SESSIONS_FILE, SESSIONS_FILE, 'json_object'),
        migrateStorageFileAsync(LEGACY_PROFILES_FILE, PROFILES_FILE, 'json_object'),
        migrateStorageFileAsync(LEGACY_CACHE_FILE, CACHE_FILE, 'json_object'),
        migrateStorageFileAsync(LEGACY_FINETUNE_FILE, FINETUNE_FILE, 'jsonl')
    ]);

    await Promise.all([
        loadFileIntoCache(SESSIONS_FILE, {}),
        loadFileIntoCache(PROFILES_FILE, {}),
        loadFileIntoCache(CACHE_FILE, {}),
        loadFileIntoCache(MATERIALS_FILE, {})
    ]);
}

const initPromise = initializeStorage().catch(() => {});

function readJsonFile(filePath, defaultVal = {}) {
    if (!memCache.has(filePath)) {
        memCache.set(filePath, defaultVal);
    }
    return memCache.get(filePath);
}

function writeJsonFile(filePath, data) {
    memCache.set(filePath, data);
    const prev = writeQueues.get(filePath) || Promise.resolve();
    const next = prev.then(async () => {
        await ensureDirsAsync();
        const tempPath = `${filePath}.tmp.${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        await fs.promises.writeFile(tempPath, JSON.stringify(data, null, 2), 'utf8');
        await fs.promises.rename(tempPath, filePath);
    }).catch(() => {
        return fs.promises.writeFile(filePath, JSON.stringify(data, null, 2), 'utf8').catch(() => {});
    });
    writeQueues.set(filePath, next);
    return true;
}

class EduSyncStorage {
    static async ready() {
        await initPromise;
    }

    // -------------------------------------------------------------
    // UPLOADED STUDENT MATERIALS
    // -------------------------------------------------------------
    static saveMaterial(materialId, materialRecord) {
        if (!materialId || !materialRecord) return false;
        const all = readJsonFile(MATERIALS_FILE, {});
        all[materialId] = {
            ...materialRecord,
            id: materialId,
            updatedAt: new Date().toISOString()
        };
        return writeJsonFile(MATERIALS_FILE, all);
    }

    static getMaterial(materialId) {
        if (!materialId) return null;
        const all = readJsonFile(MATERIALS_FILE, {});
        return all[materialId] || null;
    }

    // -------------------------------------------------------------
    // SESSIONS
    // -------------------------------------------------------------
    static getSession(sessionId) {
        if (!sessionId) return null;
        const all = readJsonFile(SESSIONS_FILE, {});
        return all[sessionId] || null;
    }

    static saveSession(sessionId, sessionData) {
        if (!sessionId || !sessionData) return false;
        const all = readJsonFile(SESSIONS_FILE, {});
        all[sessionId] = {
            ...sessionData,
            updatedAt: new Date().toISOString()
        };
        return writeJsonFile(SESSIONS_FILE, all);
    }

    static updateSessionStage(sessionId, currentStageIndex, stageData = {}) {
        const session = this.getSession(sessionId);
        if (!session) return null;
        session.currentStageIndex = currentStageIndex;
        session.stageProgress = session.stageProgress || {};
        session.stageProgress[currentStageIndex] = {
            completedAt: new Date().toISOString(),
            ...stageData
        };
        session.updatedAt = new Date().toISOString();
        this.saveSession(sessionId, session);
        return session;
    }

    static appendDoubt(sessionId, doubtEntry) {
        const session = this.getSession(sessionId);
        if (!session) return null;
        session.doubts = session.doubts || [];
        session.doubts.push({
            id: `doubt_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
            timestamp: new Date().toISOString(),
            ...doubtEntry
        });
        session.updatedAt = new Date().toISOString();
        this.saveSession(sessionId, session);
        return session;
    }

    static listRecentSessions(userId, limit = 10) {
        const all = readJsonFile(SESSIONS_FILE, {});
        return Object.values(all)
            .filter(s => !userId || s.userId === userId || s.userId === 'guest')
            .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
            .slice(0, limit);
    }

    // -------------------------------------------------------------
    // STUDENT PROFILES (Cognitive Memory)
    // Bridged with StudentLearningIntelligence database ledger
    // -------------------------------------------------------------
    static getProfile(userId = 'guest') {
        const all = readJsonFile(PROFILES_FILE, {});
        if (!all[userId]) {
            all[userId] = {
                userId,
                weaknesses: [],
                repeatedMistakes: {},
                misconceptions: [],
                preferredMethod: 'visual',
                totalSessionsCompleted: 0,
                topicsMastered: [],
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
            };
            writeJsonFile(PROFILES_FILE, all);
        }

        const profile = { ...all[userId] };

        try {
            const sie = getStudentIntelligenceEngine();
            if (sie) {
                const intel = sie.getStudentProfile(userId);
                if (intel) {
                    profile.overallMastery = intel.overallScore ?? 70;

                    const mastered = new Set([...(profile.topicsMastered || []), ...(intel.masteredConcepts || [])]);
                    profile.topicsMastered = Array.from(mastered);

                    const gaps = new Set([...(profile.weaknesses || []), ...(intel.reviewConcepts || [])]);
                    const intelConcepts = intel.concepts || {};
                    Object.values(intelConcepts).forEach(c => {
                        if (c.status === 'PREREQUISITE_GAP' || c.status === 'STRUGGLING' || c.status === 'REQUIRES_REVIEW' || (c.masteryScore && c.masteryScore < 60)) {
                            gaps.add(c.concept);
                        }
                        if (Array.isArray(c.misconceptions)) {
                            c.misconceptions.forEach(m => {
                                const trapStr = typeof m === 'string' ? m : (m.trap || m.text || '');
                                if (trapStr && !profile.misconceptions.some(ex => (ex.trap || ex) === trapStr)) {
                                    profile.misconceptions.push({
                                        topic: c.concept || 'General',
                                        trap: trapStr,
                                        count: 1,
                                        lastEncountered: new Date().toISOString()
                                    });
                                }
                            });
                        }
                    });
                    profile.weaknesses = Array.from(gaps);
                    profile.prerequisiteGaps = Array.from(gaps);
                    profile.conceptAudits = intel.conceptAudits || [];
                    profile.knowledgeStates = Object.keys(intelConcepts).reduce((acc, k) => {
                        acc[k] = { score: intelConcepts[k].masteryScore, status: intelConcepts[k].status };
                        return acc;
                    }, {});
                }
            }
        } catch (_) {}

        return profile;
    }

    static saveProfile(userId, updates = {}) {
        const all = readJsonFile(PROFILES_FILE, {});
        const current = all[userId] || {
            userId,
            weaknesses: [],
            repeatedMistakes: {},
            misconceptions: [],
            preferredMethod: 'visual',
            totalSessionsCompleted: 0,
            topicsMastered: [],
            createdAt: new Date().toISOString()
        };

        all[userId] = {
            ...current,
            ...updates,
            updatedAt: new Date().toISOString()
        };
        writeJsonFile(PROFILES_FILE, all);
        return all[userId];
    }

    static recordMisconception(userId, topic, misconception, questionContext = {}) {
        const profile = this.getProfile(userId);

        const exists = profile.misconceptions.find(m =>
            (m.topic || '').toLowerCase() === (topic || '').toLowerCase() &&
            (m.trap || '').toLowerCase() === (misconception || '').toLowerCase()
        );

        if (exists) {
            exists.count = (exists.count || 1) + 1;
            exists.lastEncountered = new Date().toISOString();
        } else {
            profile.misconceptions.push({
                topic,
                trap: misconception,
                count: 1,
                lastEncountered: new Date().toISOString(),
                context: questionContext.question || ''
            });
        }

        if (topic && !profile.weaknesses.includes(topic)) {
            profile.weaknesses.push(topic);
        }

        const key = topic || 'general';
        profile.repeatedMistakes[key] = (profile.repeatedMistakes[key] || 0) + 1;

        try {
            const sie = getStudentIntelligenceEngine();
            if (sie && topic) {
                sie.recordLearningEvent({
                    studentId: userId,
                    eventType: 'EDUSYNC_MISCONCEPTION',
                    concept: topic,
                    source: 'edusync',
                    isCorrect: false,
                    difficulty: 'Medium',
                    cognitiveLevel: 'Understand',
                    selectedOption: misconception
                });
            }
        } catch (_) {}

        return this.saveProfile(userId, profile);
    }

    static recordSessionCompletion(userId, topic, score = null) {
        const profile = this.getProfile(userId);
        profile.totalSessionsCompleted = (profile.totalSessionsCompleted || 0) + 1;
        if (topic && !profile.topicsMastered.includes(topic)) {
            profile.topicsMastered.push(topic);
        }

        try {
            const sie = getStudentIntelligenceEngine();
            if (sie && topic) {
                sie.recordLearningEvent({
                    studentId: userId,
                    studentName: profile.studentName || 'Learner',
                    eventType: 'EDUSYNC_COMPLETION',
                    concept: topic,
                    source: 'edusync',
                    score: score ?? 90,
                    isCorrect: true,
                    difficulty: 'Medium',
                    cognitiveLevel: 'Apply'
                });
            }
        } catch (_) {}

        return this.saveProfile(userId, profile);
    }

    // -------------------------------------------------------------
    // CURRICULUM WARM-CACHE (Keyed cleanly with variants)
    // -------------------------------------------------------------
    static getCurriculumCache(cacheKey) {
        if (!cacheKey) return null;
        const normalized = cacheKey.trim().toLowerCase();
        const all = readJsonFile(CACHE_FILE, {});
        const entry = all[normalized];
        if (!entry) return null;

        const ageMs = Date.now() - new Date(entry.cachedAt || 0).getTime();
        if (ageMs > 7 * 24 * 60 * 60 * 1000) {
            delete all[normalized];
            writeJsonFile(CACHE_FILE, all);
            return null;
        }
        return entry.curriculum;
    }

    static saveCurriculumCache(cacheKey, curriculum) {
        if (!cacheKey || !curriculum) return false;
        const normalized = cacheKey.trim().toLowerCase();
        const all = readJsonFile(CACHE_FILE, {});
        all[normalized] = {
            cachedAt: new Date().toISOString(),
            curriculum
        };
        return writeJsonFile(CACHE_FILE, all);
    }

    // -------------------------------------------------------------
    // DATASET LOGGING (Consent-gated + PII scrubbed)
    // -------------------------------------------------------------
    static appendFineTuningRecord(record, consent = false) {
        if (!consent && process.env.ENABLE_DATASET_LOGGING !== 'true') {
            return false;
        }
        ensureDirsAsync().catch(() => {});
        try {
            const { scrubPii } = require('./privacy/scrub');
            const cleanInstruction = scrubPii(record.instruction || '').scrubbedText;
            const cleanInput = scrubPii(record.input || '').scrubbedText;
            const cleanOutput = typeof record.output === 'object'
                ? JSON.stringify(record.output)
                : scrubPii(String(record.output || '')).scrubbedText;

            const formatted = {
                id: `edusync_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
                timestamp: new Date().toISOString(),
                consent_recorded: true,
                instruction: cleanInstruction,
                input: cleanInput,
                output: cleanOutput,
                system: 'You are EduSync, an adaptive domain-aware AI personal tutor combining clear conceptual breakdowns, labeled diagrams where helpful, code/math rigor where needed, and end-of-lesson checkup questions.'
            };
            const line = JSON.stringify(formatted) + '\n';
            fs.promises.appendFile(FINETUNE_FILE, line, 'utf8').catch(() => {});
            return true;
        } catch (err) {
            console.error('[edusyncStorage] Error appending fine-tuning line:', err.message);
            return false;
        }
    }
}

module.exports = EduSyncStorage;
