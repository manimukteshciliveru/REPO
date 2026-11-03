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

// Ensure directories exist
function ensureDirs() {
    if (!fs.existsSync(STORAGE_DIR)) fs.mkdirSync(STORAGE_DIR, { recursive: true });
    if (!fs.existsSync(DATASET_DIR)) fs.mkdirSync(DATASET_DIR, { recursive: true });
}

function readJsonFile(filePath, defaultVal = {}) {
    ensureDirs();
    if (!fs.existsSync(filePath)) {
        try {
            fs.writeFileSync(filePath, JSON.stringify(defaultVal, null, 2), 'utf8');
        } catch (_) {}
        return defaultVal;
    }
    try {
        const raw = fs.readFileSync(filePath, 'utf8');
        return JSON.parse(raw || '{}');
    } catch (err) {
        console.error(`[ecosyncStorage] Error reading ${filePath}:`, err.message);
        return defaultVal;
    }
}

function writeJsonFile(filePath, data) {
    ensureDirs();
    try {
        const tempPath = `${filePath}.tmp.${Date.now()}`;
        fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf8');
        fs.renameSync(tempPath, filePath);
        return true;
    } catch (err) {
        console.error(`[ecosyncStorage] Error writing ${filePath}:`, err.message);
        try {
            fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
            return true;
        } catch (inner) {
            console.error(`[ecosyncStorage] Direct write failed for ${filePath}:`, inner.message);
            return false;
        }
    }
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
        return all[userId];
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

        return this.saveProfile(userId, profile);
    }

    static recordSessionCompletion(userId, topic, score = null) {
        const profile = this.getProfile(userId);
        profile.totalSessionsCompleted = (profile.totalSessionsCompleted || 0) + 1;
        if (topic && !profile.topicsMastered.includes(topic)) {
            profile.topicsMastered.push(topic);
        }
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
            fs.appendFileSync(FINETUNE_FILE, line, 'utf8');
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
