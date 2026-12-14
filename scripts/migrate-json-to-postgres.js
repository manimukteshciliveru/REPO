/**
 * scripts/migrate-json-to-postgres.js
 * 
 * Migrates file-based JSON storage into Postgres / Prisma models idempotently.
 * Safe to re-run multiple times (upsert semantics).
 */

'use strict';

const fs = require('fs');
const path = require('path');
const prisma = require('../server/lib/prisma');
const { isDatabaseAvailable } = require('../server/repositories/dbStatus');

const STORAGE_DIR = path.join(__dirname, '..', 'server', 'storage', 'edusync');
const SESSIONS_FILE = path.join(STORAGE_DIR, 'sessions.json');
const PROFILES_FILE = path.join(STORAGE_DIR, 'student_profiles.json');
const CACHE_FILE = path.join(STORAGE_DIR, 'curriculum_cache.json');

async function migrate() {
    console.log('[Migration] Starting JSON to Postgres migration...');
    const dbAvailable = await isDatabaseAvailable();
    if (!dbAvailable) {
        console.warn('[Migration] Postgres is currently unreachable. Skipped DB writes, JSON files remain canonical source.');
        return { success: false, reason: 'DB_UNREACHABLE' };
    }

    let sessionsCount = 0;
    let profilesCount = 0;
    let cacheCount = 0;

    // 1. Migrate Sessions
    if (fs.existsSync(SESSIONS_FILE)) {
        try {
            const raw = fs.readFileSync(SESSIONS_FILE, 'utf8');
            const sessions = JSON.parse(raw || '{}');
            for (const [id, session] of Object.entries(sessions)) {
                await prisma.classroomSession.upsert({
                    where: { id },
                    update: {
                        teacherId: session.teacherId || 'unknown',
                        classId: session.classId || 'default',
                        subject: session.subject || 'CS',
                        unit: session.unit || 'Unit 1',
                        status: session.status || 'ACTIVE',
                        metadata: session.metadata || {}
                    },
                    create: {
                        id,
                        teacherId: session.teacherId || 'unknown',
                        classId: session.classId || 'default',
                        subject: session.subject || 'CS',
                        unit: session.unit || 'Unit 1',
                        status: session.status || 'ACTIVE',
                        startedAt: session.startedAt ? new Date(session.startedAt) : new Date(),
                        endedAt: session.endedAt ? new Date(session.endedAt) : null,
                        transcript: session.transcript || null,
                        metadata: session.metadata || {}
                    }
                });
                sessionsCount++;
            }
        } catch (e) {
            console.error('[Migration] Failed migrating sessions:', e.message);
        }
    }

    // 2. Migrate Student Profiles
    if (fs.existsSync(PROFILES_FILE)) {
        try {
            const raw = fs.readFileSync(PROFILES_FILE, 'utf8');
            const profiles = JSON.parse(raw || '{}');
            for (const [userId, profile] of Object.entries(profiles)) {
                await prisma.studentProfile.upsert({
                    where: { userId },
                    update: {
                        targetGrade: profile.targetGrade || null,
                        learningStyle: profile.learningStyle || null,
                        weakConcepts: profile.weakConcepts || [],
                        streakDays: profile.streakDays || 0
                    },
                    create: {
                        userId,
                        targetGrade: profile.targetGrade || null,
                        learningStyle: profile.learningStyle || null,
                        weakConcepts: profile.weakConcepts || [],
                        streakDays: profile.streakDays || 0
                    }
                });
                profilesCount++;
            }
        } catch (e) {
            console.error('[Migration] Failed migrating profiles:', e.message);
        }
    }

    // 3. Migrate Curriculum Cache
    if (fs.existsSync(CACHE_FILE)) {
        try {
            const raw = fs.readFileSync(CACHE_FILE, 'utf8');
            const cache = JSON.parse(raw || '{}');
            for (const [hash, item] of Object.entries(cache)) {
                await prisma.curriculumCache.upsert({
                    where: { hash },
                    update: {
                        curriculumJson: item.curriculum || item,
                        expiresAt: item.expiresAt ? new Date(item.expiresAt) : null
                    },
                    create: {
                        subject: item.subject || 'General',
                        grade: item.grade || 'Undergraduate',
                        curriculumJson: item.curriculum || item,
                        hash,
                        expiresAt: item.expiresAt ? new Date(item.expiresAt) : null
                    }
                });
                cacheCount++;
            }
        } catch (e) {
            console.error('[Migration] Failed migrating cache:', e.message);
        }
    }

    console.log(`[Migration] Completed successfully. Migrated: ${sessionsCount} sessions, ${profilesCount} profiles, ${cacheCount} cache entries.`);
    return { success: true, sessionsCount, profilesCount, cacheCount };
}

if (require.main === module) {
    migrate().then(() => process.exit(0)).catch(err => {
        console.error(err);
        process.exit(1);
    });
}

module.exports = { migrate };

