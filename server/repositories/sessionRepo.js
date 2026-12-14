const fs = require('fs');
const path = require('path');
const prisma = require('../lib/prisma');
const { isDatabaseAvailable } = require('./dbStatus');

const { migrateRepoFileSync } = require('./legacyMigration');

const SESSIONS_FILE = path.join(__dirname, '..', 'data', 'edusync_classroom_sessions.json');
const TEACHER_SESSIONS_FILE = path.join(__dirname, '..', 'data', 'edusync_teacher_sessions.json');
const DISPUTES_FILE = path.join(__dirname, '..', 'data', 'edusync_disputes.json');
const AUDIT_FILE = path.join(__dirname, '..', 'data', 'edusync_audit.json');

migrateRepoFileSync(path.join(__dirname, '..', 'data', 'ecosync_classroom_sessions.json'), SESSIONS_FILE);
migrateRepoFileSync(path.join(__dirname, '..', 'data', 'ecosync_teacher_sessions.json'), TEACHER_SESSIONS_FILE);
migrateRepoFileSync(path.join(__dirname, '..', 'data', 'ecosync_disputes.json'), DISPUTES_FILE);
migrateRepoFileSync(path.join(__dirname, '..', 'data', 'ecosync_audit.json'), AUDIT_FILE);

const memorySessions = new Map();
const memoryTeacherSessions = new Map();
const memoryDisputes = new Map();
const memoryAudits = [];

function loadJsonSafe(filePath, mapOrList) {
    try {
        if (fs.existsSync(filePath)) {
            const raw = fs.readFileSync(filePath, 'utf8');
            const data = JSON.parse(raw || '[]');
            if (Array.isArray(mapOrList)) {
                mapOrList.push(...data);
            } else {
                for (const item of data) {
                    mapOrList.set(item.id, item);
                }
            }
        }
    } catch (e) {}
}

function saveJsonSafe(filePath, mapOrList) {
    try {
        const dir = path.dirname(filePath);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        const data = Array.isArray(mapOrList) ? mapOrList : Array.from(mapOrList.values());
        fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
    } catch (e) {}
}

// Initial bootstrap
loadJsonSafe(SESSIONS_FILE, memorySessions);
loadJsonSafe(TEACHER_SESSIONS_FILE, memoryTeacherSessions);
loadJsonSafe(DISPUTES_FILE, memoryDisputes);
loadJsonSafe(AUDIT_FILE, memoryAudits);

// --- ClassroomSession ---
async function createClassroomSession(sessionData) {
    const dbOk = await isDatabaseAvailable();
    const id = sessionData.id || 'cs_' + Math.random().toString(36).slice(2);
    const doc = {
        id,
        teacherId: String(sessionData.teacherId || 'unknown'),
        classId: String(sessionData.classId || 'default'),
        subject: sessionData.subject || 'Computer Science',
        unit: sessionData.unit || 'Unit 1',
        status: sessionData.status || 'ACTIVE',
        startedAt: sessionData.startedAt ? new Date(sessionData.startedAt) : new Date(),
        endedAt: sessionData.endedAt ? new Date(sessionData.endedAt) : null,
        transcript: sessionData.transcript || null,
        metadata: sessionData.metadata || {}
    };

    if (dbOk) {
        try {
            return await prisma.classroomSession.create({ data: doc });
        } catch (e) {}
    }

    memorySessions.set(id, doc);
    saveJsonSafe(SESSIONS_FILE, memorySessions);
    return doc;
}

async function getClassroomSession(id) {
    const dbOk = await isDatabaseAvailable();
    if (dbOk) {
        try {
            return await prisma.classroomSession.findUnique({ where: { id: String(id) } });
        } catch (e) {}
    }
    return memorySessions.get(String(id)) || null;
}

// --- TeacherDepthSession ---
async function createTeacherDepthSession(sessionData) {
    const dbOk = await isDatabaseAvailable();
    const id = sessionData.id || 'tds_' + Math.random().toString(36).slice(2);
    const doc = {
        id,
        teacherId: String(sessionData.teacherId || 'teacher_default'),
        unit: sessionData.unit || 'Unit 1',
        subject: sessionData.subject || 'General',
        transcriptHash: sessionData.transcriptHash || null,
        durationSec: sessionData.durationSec || 0,
        overallScore: Number(sessionData.overallScore || 0),
        scores: sessionData.scores || {},
        strengths: sessionData.strengths || [],
        weaknesses: sessionData.weaknesses || [],
        improvements: sessionData.improvements || [],
        status: sessionData.status || 'COMPLETED',
        createdAt: sessionData.createdAt ? new Date(sessionData.createdAt) : new Date()
    };

    if (dbOk) {
        try {
            return await prisma.teacherDepthSession.create({ data: doc });
        } catch (e) {}
    }

    memoryTeacherSessions.set(id, doc);
    saveJsonSafe(TEACHER_SESSIONS_FILE, memoryTeacherSessions);
    return doc;
}

async function getTeacherDepthSession(id) {
    const dbOk = await isDatabaseAvailable();
    if (dbOk) {
        try {
            return await prisma.teacherDepthSession.findUnique({ where: { id: String(id) } });
        } catch (e) {}
    }
    return memoryTeacherSessions.get(String(id)) || null;
}

async function listTeacherDepthSessions(teacherId) {
    const dbOk = await isDatabaseAvailable();
    if (dbOk) {
        try {
            const where = teacherId ? { teacherId: String(teacherId) } : {};
            return await prisma.teacherDepthSession.findMany({
                where,
                orderBy: { createdAt: 'desc' }
            });
        } catch (e) {}
    }
    const all = Array.from(memoryTeacherSessions.values());
    if (teacherId) {
        return all.filter(s => s.teacherId === String(teacherId));
    }
    return all;
}

// --- DisputeTicket ---
async function createDisputeTicket(disputeData) {
    const dbOk = await isDatabaseAvailable();
    const id = disputeData.id || 'disp_' + Math.random().toString(36).slice(2);
    const doc = {
        id,
        sessionId: String(disputeData.sessionId),
        teacherId: String(disputeData.teacherId),
        dimension: String(disputeData.dimension),
        reason: String(disputeData.reason),
        status: disputeData.status || 'OPEN',
        resolutionNotes: disputeData.resolutionNotes || null,
        createdAt: disputeData.createdAt ? new Date(disputeData.createdAt) : new Date(),
        resolvedAt: disputeData.resolvedAt ? new Date(disputeData.resolvedAt) : null
    };

    if (dbOk) {
        try {
            return await prisma.disputeTicket.create({ data: doc });
        } catch (e) {}
    }

    memoryDisputes.set(id, doc);
    saveJsonSafe(DISPUTES_FILE, memoryDisputes);
    return doc;
}

async function getDisputeTicket(id) {
    const dbOk = await isDatabaseAvailable();
    if (dbOk) {
        try {
            return await prisma.disputeTicket.findUnique({ where: { id: String(id) } });
        } catch (e) {}
    }
    return memoryDisputes.get(String(id)) || null;
}

// --- EduSyncAuditLog ---
async function logAudit(auditData) {
    const dbOk = await isDatabaseAvailable();
    const doc = {
        id: auditData.id || 'aud_' + Math.random().toString(36).slice(2),
        actorId: auditData.actorId || null,
        action: String(auditData.action),
        entityType: String(auditData.entityType),
        entityId: auditData.entityId ? String(auditData.entityId) : null,
        payload: auditData.payload || {},
        ipAddress: auditData.ipAddress || null,
        timestamp: auditData.timestamp ? new Date(auditData.timestamp) : new Date()
    };

    if (dbOk) {
        try {
            return await prisma.eduSyncAuditLog.create({ data: doc });
        } catch (e) {}
    }

    memoryAudits.push(doc);
    saveJsonSafe(AUDIT_FILE, memoryAudits);
    return doc;
}

module.exports = {
    createClassroomSession,
    getClassroomSession,
    createTeacherDepthSession,
    getTeacherDepthSession,
    listTeacherDepthSessions,
    createDisputeTicket,
    getDisputeTicket,
    logAudit
};

