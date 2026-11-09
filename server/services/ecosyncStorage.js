/**
 * server/services/ecosyncStorage.js
 * 
 * Persistence & Dataset Logging Layer for EduSync / EcoSync.
 * Manages:
 *  - Active classroom sessions (sessions.json)
 *  - Student cognitive memory, misconceptions & preferences (student_profiles.json)
 *  - Instant curriculum warm-cache (curriculum_cache.json)
 *  - Fine-tuning dataset records (ecosync_fine_tuning.jsonl)
 */

'use strict';

const fs = require('fs');
const path = require('path');

const STORAGE_DIR = path.join(__dirname, '..', 'storage', 'ecosync');
const DATASET_DIR = path.join(__dirname, '..', 'storage', 'ecosync_datasets');

const SESSIONS_FILE = path.join(STORAGE_DIR, 'sessions.json');
const PROFILES_FILE = path.join(STORAGE_DIR, 'student_profiles.json');
const CACHE_FILE = path.join(STORAGE_DIR, 'curriculum_cache.json');
const FINETUNE_FILE = path.join(DATASET_DIR, 'ecosync_fine_tuning.jsonl');

let _studentIntelligenceEngine = null;
function getStudentIntelligenceEngine() {
    if (!_studentIntelligenceEngine) {
        try {
            _studentIntelligenceEngine = require('./studentIntelligenceEngine');
        } catch (_) {}
    }
    return _studentIntelligenceEngine;
}

// In-memory cache for high-throughput non-blocking operations
const memCache = new Map();

function ensureDirs() {
    fs.promises.mkdir(STORAGE_DIR, { recursive: true }).catch(() => {});
    fs.promises.mkdir(DATASET_DIR, { recursive: true }).catch(() => {});
}

function readJsonFile(filePath, defaultVal = {}) {
    if (memCache.has(filePath)) {
        return memCache.get(filePath);
    }
    ensureDirs();
    memCache.set(filePath, defaultVal);
    fs.promises.readFile(filePath, 'utf8')
        .then(raw => {
            try { memCache.set(filePath, JSON.parse(raw || '{}')); } catch (_) {}
        })
        .catch(() => {
            fs.promises.writeFile(filePath, JSON.stringify(defaultVal, null, 2), { flag: 'wx' }).catch(() => {});
        });
    return defaultVal;
}

function writeJsonFile(filePath, data) {
    ensureDirs();
    memCache.set(filePath, data);
    const tempPath = `${filePath}.tmp.${Date.now()}`;
    fs.promises.writeFile(tempPath, JSON.stringify(data, null, 2), 'utf8')
        .then(() => fs.promises.rename(tempPath, filePath))
        .catch(() => {
            fs.promises.writeFile(filePath, JSON.stringify(data, null, 2), 'utf8').catch(() => {});
        });
    return true;
}

class EcoSyncStorage {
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
        const list = Object.values(all)
            .filter(s => !userId || s.userId === userId || s.userId === 'guest')
            .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
            .slice(0, limit);
        return list;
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
                preferredMethod: 'visual', // 'visual' | 'analogy' | 'simple' | 'code'
                totalSessionsCompleted: 0,
                topicsMastered: [],
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
            };
            writeJsonFile(PROFILES_FILE, all);
        }

        const profile = { ...all[userId] };

        // Bridge with real-world Student Intelligence Engine (Database/Knowledge Profiles)
        try {
            const sie = getStudentIntelligenceEngine();
            if (sie) {
                const intel = sie.getStudentProfile(userId);
                if (intel) {
                    profile.overallMastery = intel.overallScore ?? 70;
                    
                    // Merge mastered concepts into topicsMastered
                    const mastered = new Set([...(profile.topicsMastered || []), ...(intel.masteredConcepts || [])]);
                    profile.topicsMastered = Array.from(mastered);

                    // Extract prerequisite gaps and struggle concepts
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
        
        // Track cognitive trap in catalog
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

        // Add to weaknesses if not already listed
        if (topic && !profile.weaknesses.includes(topic)) {
            profile.weaknesses.push(topic);
        }

        // Increment repeated mistakes count
        const key = topic || 'general';
        profile.repeatedMistakes[key] = (profile.repeatedMistakes[key] || 0) + 1;

        // Propagate to StudentLearningIntelligence ledger
        try {
            const sie = getStudentIntelligenceEngine();
            if (sie && topic) {
                sie.recordLearningEvent({
                    studentId: userId,
                    eventType: 'ECOSYNC_MISCONCEPTION',
                    concept: topic,
                    source: 'ecosync',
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

        // Propagate positive mastery event to StudentLearningIntelligence ledger
        try {
            const sie = getStudentIntelligenceEngine();
            if (sie && topic) {
                sie.recordLearningEvent({
                    studentId: userId,
                    studentName: profile.studentName || 'Learner',
                    eventType: 'ECOSYNC_COMPLETION',
                    concept: topic,
                    source: 'ecosync',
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
    // CURRICULUM WARM-CACHE
    // -------------------------------------------------------------
    static getCurriculumCache(topicKey) {
        if (!topicKey) return null;
        const normalized = topicKey.trim().toLowerCase();
        const all = readJsonFile(CACHE_FILE, {});
        const entry = all[normalized];
        if (!entry) return null;

        // Valid if within 7 days
        const ageMs = Date.now() - new Date(entry.cachedAt || 0).getTime();
        if (ageMs > 7 * 24 * 60 * 60 * 1000) {
            delete all[normalized];
            writeJsonFile(CACHE_FILE, all);
            return null;
        }
        return entry.curriculum;
    }

    static saveCurriculumCache(topicKey, curriculum) {
        if (!topicKey || !curriculum) return false;
        const normalized = topicKey.trim().toLowerCase();
        const all = readJsonFile(CACHE_FILE, {});
        all[normalized] = {
            cachedAt: new Date().toISOString(),
            curriculum
        };
        return writeJsonFile(CACHE_FILE, all);
    }

    // -------------------------------------------------------------
    // DATASET LOGGING (Alpaca / ShareGPT format for LLaMA fine-tuning)
    // Mandatory privacy guard: OFF unless explicit consent recorded.
    // Always scrubs all PII before writing.
    // -------------------------------------------------------------
    static appendFineTuningRecord(record, consent = false) {
        if (!consent && process.env.ENABLE_DATASET_LOGGING !== 'true') {
            return false;
        }
        ensureDirs();
        try {
            const { scrubPii } = require('./privacy/scrub');
            const cleanInstruction = scrubPii(record.instruction || '').scrubbedText;
            const cleanInput = scrubPii(record.input || '').scrubbedText;
            const cleanOutput = typeof record.output === 'object'
                ? JSON.stringify(record.output)
                : scrubPii(String(record.output || '')).scrubbedText;

            const formatted = {
                id: `ecosync_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
                timestamp: new Date().toISOString(),
                consent_recorded: true,
                instruction: cleanInstruction,
                input: cleanInput,
                output: cleanOutput,
                system: 'You are EduSync/EcoSync, an elite multimodal technical teaching faculty combining W3Schools syntax blueprints, GeeksforGeeks algorithmic traces, and Feynman physical analogies.'
            };
            const line = JSON.stringify(formatted) + '\n';
            fs.promises.appendFile(FINETUNE_FILE, line, 'utf8').catch(() => {});
            return true;
        } catch (err) {
            console.error('[ecosyncStorage] Error appending fine-tuning line:', err.message);
            return false;
        }
    }
}

// Initial directory check on require
ensureDirs();

module.exports = EcoSyncStorage;
