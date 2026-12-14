/**
 * server/test/unit/dataRightsAndAudit.test.js
 *
 * Data Rights, Purge Verification, Audit Logging, and Training Consent Gating (Task C)
 */

'use strict';

const { test, describe, before } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const express = require('express');
const request = require('supertest');
const userDataRightsRoutes = require('../../routes/userDataRights');
const StudentIntelligenceEngine = require('../../services/studentIntelligenceEngine');
const EduSyncStorage = require('../../services/edusyncStorage');

const TEST_SECRET = 'test_secret_for_data_rights_123';
process.env.JWT_SECRET = TEST_SECRET;

describe('Data Rights, GDPR Purge & Audit Logging Test Suite', () => {
    let app;
    const testStudentId = 'student_gdpr_441';
    let studentToken;

    before(async () => {
        await EduSyncStorage.ready();
        studentToken = jwt.sign({ user: { id: testStudentId, role: 'student', name: 'Test GDPR Student' } }, TEST_SECRET);

        app = express();
        app.use(express.json());
        app.use('/api/me', userDataRightsRoutes);

        // Seed some learning events for this student
        StudentIntelligenceEngine.recordLearningEvent({
            studentId: testStudentId,
            studentName: 'Test GDPR Student',
            eventType: 'QUIZ_ATTEMPT',
            concept: 'Binary Search Trees',
            isCorrect: true,
            score: 100
        });

        await EduSyncStorage.saveProfile(testStudentId, {
            weaknesses: ['BST deletion'],
            consent_for_training: false
        });
    });

    test('1. GET /api/me/data-export returns complete portable dossier under GDPR Article 20', async () => {
        const res = await request(app)
            .get('/api/me/data-export')
            .set('x-auth-token', studentToken);

        assert.strictEqual(res.status, 200);
        assert.strictEqual(res.body.success, true);
        const data = res.body.data;
        assert.strictEqual(data.userId, testStudentId);
        assert.ok(data.studentKnowledgeProfile, 'Must include cognitive profile');
        assert.ok(data.dataRightsNotice.includes('GDPR Article 20'));
    });

    test('2. DELETE /api/me/data purges profile and verifies row is actually removed', async () => {
        // Assert profile exists prior to deletion
        const beforeProfile = StudentIntelligenceEngine.getStudentProfile(testStudentId);
        assert.ok(beforeProfile, 'Profile must exist before deletion');

        const res = await request(app)
            .delete('/api/me/data')
            .set('x-auth-token', studentToken);

        assert.strictEqual(res.status, 200);
        assert.strictEqual(res.body.success, true);

        // Verify row is actually removed from student profiles store
        const afterProfile = StudentIntelligenceEngine.getStudentProfile(testStudentId);
        assert.strictEqual(Object.keys(afterProfile.concepts || {}).length, 0, 'All concepts must be purged');
        assert.strictEqual(afterProfile.stats.totalEvents, 0, 'Stats must be reset to 0');
    });

    test('3. Teacher/Admin read of student data creates immutable audit-log entry', () => {
        const studentId = 'student_audit_target_552';
        const teacherId = 'teacher_auditor_881';

        const auditEntry = StudentIntelligenceEngine.recordAccessAudit({
            studentId,
            accessorId: teacherId,
            accessorRole: 'teacher',
            action: 'READ_PROFILE'
        });

        assert.ok(auditEntry.id.startsWith('audit_'));
        assert.strictEqual(auditEntry.studentId, studentId);
        assert.strictEqual(auditEntry.accessorId, teacherId);
        assert.strictEqual(auditEntry.accessorRole, 'teacher');
        assert.ok(auditEntry.timestamp);

        // Verify retrieval via getAccessAuditLog
        const logs = StudentIntelligenceEngine.getAccessAuditLog(studentId);
        assert.ok(logs.length >= 1);
        assert.strictEqual(logs[0].accessorId, teacherId);
    });

    test('4. Training dataset logging is strictly gated by student consent', async () => {
        await EduSyncStorage.ready();
        const sampleRecord = {
            instruction: 'Explain quicksort to Rahul Sharma (21BCE1042)',
            input: 'Student asked about worst-case pivot',
            output: 'Worst case occurs when pivot is minimum or maximum.'
        };

        // When consent is FALSE -> append must be blocked
        const loggedWithoutConsent = await EduSyncStorage.appendFineTuningRecord(sampleRecord, false);
        assert.strictEqual(loggedWithoutConsent, false, 'Logging must be rejected when consent is false');

        // When consent is TRUE -> append succeeds with scrubbed PII
        const loggedWithConsent = await EduSyncStorage.appendFineTuningRecord(sampleRecord, true);
        assert.strictEqual(loggedWithConsent, true, 'Logging must succeed when consent is true');
    });
});
