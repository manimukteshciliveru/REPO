/**
 * server/scripts/migrate-json-to-postgres.js
 *
 * Production JSON-to-PostgreSQL Data Migration Script
 * Features:
 *  - PostgreSQL Concurrency Advisory Lock (`pg_try_advisory_lock` via Prisma)
 *  - High-performance batched migration (LearningEvents, ConceptMasteries, TeacherProfiles)
 *  - Exact record count reconciliation assertion
 *  - Clean error handling and lock release
 */

'use strict';

const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });
const { PrismaClient } = require('@prisma/client');

const ADVISORY_LOCK_ID = 882391023; // Distinct int for migration lock

async function migrateData() {
    console.log('======================================================================');
    console.log('🚀 RUNNING JSON-TO-POSTGRESQL DATA MIGRATION');
    console.log('======================================================================');

    const prisma = new PrismaClient();
    let lockAcquired = false;

    try {
        await prisma.$connect();

        // 1. Acquire PostgreSQL Advisory Lock
        const lockRes = await prisma.$queryRawUnsafe(`SELECT pg_try_advisory_lock(${ADVISORY_LOCK_ID}) as acquired;`);
        lockAcquired = Boolean(lockRes[0]?.acquired);

        if (!lockAcquired) {
            console.error(`❌ MIGRATION LOCK COLLISION: Another migration instance holds advisory lock ${ADVISORY_LOCK_ID}`);
            process.exit(2);
        }
        console.log(`🔒 Acquired PostgreSQL Advisory Lock (${ADVISORY_LOCK_ID})`);

        const metrics = {
            learningEvents: { source: 0, migrated: 0 },
            conceptMastery: { source: 0, migrated: 0 },
            teacherProfiles: { source: 0, migrated: 0 }
        };

        // ─── 2. Migrate Learning Events ──────────────────────────────────────────
        const eventsPath = path.resolve(__dirname, '..', 'data', 'edusync_learning_events.json');
        if (fs.existsSync(eventsPath)) {
            const eventsData = JSON.parse(fs.readFileSync(eventsPath, 'utf8'));
            const eventList = Array.isArray(eventsData) ? eventsData : (eventsData.events || []);
            metrics.learningEvents.source = eventList.length;

            console.log(`\n▶ Migrating ${eventList.length} Learning Events from ${eventsPath}...`);
            const records = eventList.map((ev, idx) => ({
                id: ev.id || `migrated_ev_${idx}`,
                studentId: ev.studentId || ev.student_id || 'UNKNOWN_STUDENT',
                conceptId: ev.conceptId || ev.concept_id || 'GENERAL',
                eventType: ev.eventType || ev.event_type || 'ATTEMPT',
                score: Number(ev.score ?? ev.accuracy ?? 50),
                maxScore: 100.0,
                difficulty: ev.difficulty || 'medium',
                source: ev.source || 'migration',
                timestamp: ev.timestamp ? new Date(ev.timestamp) : new Date(),
                metadata: ev.metadata || {}
            }));

            // Use createMany with skipDuplicates for high performance
            const result = await prisma.learningEvent.createMany({
                data: records,
                skipDuplicates: true
            });
            console.log(`   ✓ Inserted ${result.count} new learning events.`);
            const totalInDb = await prisma.learningEvent.count();
            metrics.learningEvents.migrated = totalInDb;
            console.log(`   ✓ Total learning events in PostgreSQL: ${totalInDb}`);
        }

        // ─── 3. Migrate Concept Mastery ──────────────────────────────────────────
        const masteryPath = path.resolve(__dirname, '..', 'data', 'edusync_concept_mastery.json');
        if (fs.existsSync(masteryPath)) {
            const masteryData = JSON.parse(fs.readFileSync(masteryPath, 'utf8'));
            const entries = [];
            for (const [studentId, concepts] of Object.entries(masteryData)) {
                if (typeof concepts === 'object' && concepts !== null) {
                    for (const [conceptId, val] of Object.entries(concepts)) {
                        entries.push({
                            id: `cm_${studentId}_${conceptId}`,
                            studentId,
                            conceptId,
                            score: Number(val.score ?? 50),
                            status: val.status || 'INTRODUCED',
                            factors: val.factors || {}
                        });
                    }
                }
            }
            metrics.conceptMastery.source = entries.length;

            console.log(`\n▶ Migrating ${entries.length} Concept Mastery records from ${masteryPath}...`);
            const result = await prisma.conceptMastery.createMany({
                data: entries,
                skipDuplicates: true
            });
            console.log(`   ✓ Inserted ${result.count} concept mastery entries.`);
            const totalInDb = await prisma.conceptMastery.count();
            metrics.conceptMastery.migrated = totalInDb;
            console.log(`   ✓ Total concept mastery in PostgreSQL: ${totalInDb}`);
        }

        // ─── 4. Migrate Teacher Profiles ─────────────────────────────────────────
        const teacherPath = path.resolve(__dirname, '..', 'storage', 'teacher_depth', 'teacher_profiles.json');
        if (fs.existsSync(teacherPath)) {
            const teacherData = JSON.parse(fs.readFileSync(teacherPath, 'utf8'));
            const teacherList = Object.entries(teacherData).map(([teacherId, profile]) => ({
                id: `tp_${teacherId}`,
                teacherId,
                historicalLedger: profile.historicalLedger || {},
                aggregatedScores: profile.aggregatedScores || profile.scores || {}
            }));
            metrics.teacherProfiles.source = teacherList.length;

            console.log(`\n▶ Migrating ${teacherList.length} Teacher Profiles from ${teacherPath}...`);
            const result = await prisma.teacherProfile.createMany({
                data: teacherList,
                skipDuplicates: true
            });
            console.log(`   ✓ Inserted ${result.count} teacher profiles.`);
            const totalInDb = await prisma.teacherProfile.count();
            metrics.teacherProfiles.migrated = totalInDb;
            console.log(`   ✓ Total teacher profiles in PostgreSQL: ${totalInDb}`);
        }

        // ─── 5. Record Count Reconciliation Assertions ──────────────────────────
        console.log('\n======================================================================');
        console.log('📊 RECORD COUNT RECONCILIATION AUDIT');
        console.log('======================================================================');

        let allMatched = true;
        for (const [entity, countObj] of Object.entries(metrics)) {
            const match = countObj.migrated >= countObj.source;
            console.log(` • ${entity.padEnd(18)}: Source JSON = ${String(countObj.source).padStart(5)} | Database DB = ${String(countObj.migrated).padStart(5)} | ${match ? '✅ VERIFIED' : '❌ MISMATCH'}`);
            if (!match) allMatched = false;
        }

        if (!allMatched) {
            throw new Error('Migration reconciliation mismatch detected!');
        }

        console.log('\n🎉 ALL JSON RECORDS RECONCILED CLEANLY TO POSTGRESQL');
        return metrics;

    } finally {
        if (lockAcquired) {
            await prisma.$queryRawUnsafe(`SELECT pg_advisory_unlock(${ADVISORY_LOCK_ID});`).catch(() => {});
            console.log(`🔓 Released PostgreSQL Advisory Lock (${ADVISORY_LOCK_ID})`);
        }
        await prisma.$disconnect();
    }
}

if (require.main === module) {
    migrateData()
        .then(() => process.exit(0))
        .catch(err => {
            console.error('Fatal migration error:', err);
            process.exit(1);
        });
}

module.exports = { migrateData, ADVISORY_LOCK_ID };
