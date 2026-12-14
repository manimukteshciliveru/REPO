const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('crypto');
const prisma = require('../lib/prisma');
const { isDatabaseAvailable } = require('./dbStatus');

const { migrateRepoFileSync } = require('./legacyMigration');

const LEGACY_FALLBACK_FILE = path.join(__dirname, '..', 'data', 'ecosync_learning_events.json');
const FALLBACK_FILE = path.join(__dirname, '..', 'data', 'edusync_learning_events.json');

// In-memory cache / fallback buffer
let memoryEvents = [];
let initializedFromFile = false;

function ensureFallbackLoaded() {
    if (initializedFromFile) return;
    migrateRepoFileSync(LEGACY_FALLBACK_FILE, FALLBACK_FILE);
    try {
        if (fs.existsSync(FALLBACK_FILE)) {
            const data = fs.readFileSync(FALLBACK_FILE, 'utf8');
            memoryEvents = JSON.parse(data || '[]');
        }
    } catch (e) {
        memoryEvents = [];
    }
    initializedFromFile = true;
}

function persistFallback() {
    try {
        const dir = path.dirname(FALLBACK_FILE);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(FALLBACK_FILE, JSON.stringify(memoryEvents, null, 2), 'utf8');
    } catch (e) {
        // Silently swallow write errors on fallback
    }
}

async function recordEvent(eventData) {
    const dbOk = await isDatabaseAvailable();
    const event = {
        id: eventData.id || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : (Date.now().toString(36) + Math.random().toString(36).slice(2))),
        studentId: String(eventData.studentId),
        conceptId: String(eventData.conceptId),
        eventType: eventData.eventType || 'ATTEMPT',
        score: Number(eventData.score || 0),
        maxScore: Number(eventData.maxScore || 100.0),
        difficulty: eventData.difficulty || 'medium',
        source: eventData.source || 'quiz',
        timestamp: eventData.timestamp ? new Date(eventData.timestamp) : new Date(),
        metadata: eventData.metadata || {}
    };

    if (dbOk) {
        try {
            return await prisma.learningEvent.create({
                data: {
                    id: event.id,
                    studentId: event.studentId,
                    conceptId: event.conceptId,
                    eventType: event.eventType,
                    score: event.score,
                    maxScore: event.maxScore,
                    difficulty: event.difficulty,
                    source: event.source,
                    timestamp: event.timestamp,
                    metadata: event.metadata
                }
            });
        } catch (dbErr) {
            // Fall back to memory on unexpected failure
        }
    }

    ensureFallbackLoaded();
    memoryEvents.push(event);
    persistFallback();
    return event;
}

async function getEvents(studentId, conceptId) {
    const dbOk = await isDatabaseAvailable();
    if (dbOk) {
        try {
            const where = { studentId: String(studentId) };
            if (conceptId) where.conceptId = String(conceptId);
            return await prisma.learningEvent.findMany({
                where,
                orderBy: { timestamp: 'asc' }
            });
        } catch (dbErr) {
            // Fall through to memory
        }
    }

    ensureFallbackLoaded();
    return memoryEvents.filter(e => {
        if (e.studentId !== String(studentId)) return false;
        if (conceptId && e.conceptId !== String(conceptId)) return false;
        return true;
    }).sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
}

async function countEvents(studentId, conceptId) {
    const dbOk = await isDatabaseAvailable();
    if (dbOk) {
        try {
            const where = {};
            if (studentId) where.studentId = String(studentId);
            if (conceptId) where.conceptId = String(conceptId);
            return await prisma.learningEvent.count({ where });
        } catch (dbErr) {
            // Fall through
        }
    }

    ensureFallbackLoaded();
    return memoryEvents.filter(e => {
        if (studentId && e.studentId !== String(studentId)) return false;
        if (conceptId && e.conceptId !== String(conceptId)) return false;
        return true;
    }).length;
}

function clearMemoryStore() {
    memoryEvents = [];
    initializedFromFile = true;
    try {
        if (fs.existsSync(FALLBACK_FILE)) fs.unlinkSync(FALLBACK_FILE);
    } catch (e) {}
}

module.exports = {
    recordEvent,
    getEvents,
    countEvents,
    clearMemoryStore
};

