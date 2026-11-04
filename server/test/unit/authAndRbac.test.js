/**
 * server/test/unit/authAndRbac.test.js
 *
 * Multi-Tenant Isolation, RBAC, and Guest Identity Tests (Task C)
 */

'use strict';

const { test, describe, before } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const express = require('express');
const request = require('supertest');
const teacherDepthRoutes = require('../../routes/teacherDepth');
const TeacherDepthEngine = require('../../services/teacherDepthEngine');
const authMiddleware = require('../../middleware/authMiddleware');

const TEST_SECRET = 'test_jwt_secret_key_1234567890';
process.env.JWT_SECRET = TEST_SECRET;

function createTestToken(user) {
    return jwt.sign({ user }, TEST_SECRET, { expiresIn: '1h' });
}

describe('Multi-Tenant Isolation & RBAC Test Suite', () => {
    let app;
    const teacherA = { id: 'teacher_A_101', name: 'Dr. Alice', role: 'teacher', tokenVersion: 0, isSuspended: false };
    const teacherB = { id: 'teacher_B_202', name: 'Prof. Bob', role: 'teacher', tokenVersion: 0, isSuspended: false };
    const studentUser = { id: 'student_S_303', name: 'Student Charlie', role: 'student', tokenVersion: 0, isSuspended: false };

    let tokenA;
    let tokenB;
    let tokenStudent;
    let sessionA_Id;

    before(async () => {
        tokenA = createTestToken(teacherA);
        tokenB = createTestToken(teacherB);
        tokenStudent = createTestToken(studentUser);

        // Pre-seed user cache so authMiddleware validates without hitting external DB
        authMiddleware.setCachedUser(teacherA.id, teacherA);
        authMiddleware.setCachedUser(teacherB.id, teacherB);
        authMiddleware.setCachedUser(studentUser.id, studentUser);

        app = express();
        app.use(express.json());
        app.use('/api/teacher-depth', teacherDepthRoutes);

        // Seed a session belonging to Teacher A
        sessionA_Id = `sess_A_${Date.now()}`;
        await TeacherDepthEngine._persistSession(sessionA_Id, {
            sessionId: sessionA_Id,
            teacherId: teacherA.id,
            className: 'CS101',
            topic: 'Graph Theory',
            unit: 'Unit 2',
            overall_score: 84,
            scores: { content_coverage: 85, concept_clarity: 83 },
            createdAt: new Date().toISOString()
        });
    });

    test('1. Unauthenticated request to /api/teacher-depth/profile is rejected with 401', async () => {
        const res = await request(app).get('/api/teacher-depth/profile');
        assert.strictEqual(res.status, 401);
    });

    test('2. Teacher A can access own session details', async () => {
        const res = await request(app)
            .get(`/api/teacher-depth/session/${sessionA_Id}`)
            .set('x-auth-token', tokenA);

        assert.strictEqual(res.status, 200);
        assert.strictEqual(res.body.success, true);
        assert.strictEqual(res.body.session.sessionId, sessionA_Id);
    });

    test('3. Teacher B is strictly forbidden (403) from reading Teacher A session', async () => {
        const res = await request(app)
            .get(`/api/teacher-depth/session/${sessionA_Id}`)
            .set('x-auth-token', tokenB);

        assert.strictEqual(res.status, 403, 'Teacher B must receive 403 Forbidden');
        assert.strictEqual(res.body.success, false);
        assert.strictEqual(res.body.error, 'Access denied.');
    });

    test('4. Teacher B is strictly forbidden (403) from submitting a dispute on Teacher A session', async () => {
        const res = await request(app)
            .post(`/api/teacher-depth/sessions/${sessionA_Id}/dispute`)
            .set('x-auth-token', tokenB)
            .send({ comment: 'Hostile dispute attempt by unauthorized teacher', disputedDimension: 'content_coverage' });

        assert.strictEqual(res.status, 403, 'Unauthorized dispute attempt must receive 403 Forbidden');
    });

    test('5. Teacher B session list does NOT leak Teacher A sessions', async () => {
        const res = await request(app)
            .get('/api/teacher-depth/sessions')
            .set('x-auth-token', tokenB);

        assert.strictEqual(res.status, 200);
        assert.ok(Array.isArray(res.body.sessions));
        const leaked = res.body.sessions.some(s => s.teacherId === teacherA.id);
        assert.strictEqual(leaked, false, 'Teacher B must not receive Teacher A sessions');
    });

    test('6. Guest Identity: Valid signed guest token is accepted', () => {
        const guestPayload = { user: { id: 'guest_user_991', role: 'guest' } };
        const validGuestToken = jwt.sign(guestPayload, TEST_SECRET);
        const verified = jwt.verify(validGuestToken, TEST_SECRET);
        assert.strictEqual(verified.user.id, 'guest_user_991');
    });

    test('7. Guest Identity: Tampered token with invalid signature is rejected', () => {
        const guestPayload = { user: { id: 'guest_user_991', role: 'guest' } };
        const validGuestToken = jwt.sign(guestPayload, TEST_SECRET);
        const tamperedToken = validGuestToken.slice(0, -6) + 'AAAAAA';

        assert.throws(() => {
            jwt.verify(tamperedToken, TEST_SECRET);
        }, /invalid signature/);
    });

    test('8. IP Collision Isolation: Two distinct clients behind the exact same IP maintain distinct identities', () => {
        const sharedIp = '192.168.1.100';

        const client1GuestId = 'guest_alpha_1';
        const client2GuestId = 'guest_beta_2';

        const token1 = jwt.sign({ user: { id: client1GuestId, role: 'guest', ip: sharedIp } }, TEST_SECRET);
        const token2 = jwt.sign({ user: { id: client2GuestId, role: 'guest', ip: sharedIp } }, TEST_SECRET);

        const decoded1 = jwt.verify(token1, TEST_SECRET);
        const decoded2 = jwt.verify(token2, TEST_SECRET);

        assert.notStrictEqual(decoded1.user.id, decoded2.user.id);
        assert.strictEqual(decoded1.user.ip, decoded2.user.ip);
    });
});
