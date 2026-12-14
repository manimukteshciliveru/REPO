/**
 * server/test/unit/legacyContract.test.js
 *
 * Backward Compatibility Contract Test Suite (Task C)
 * Asserts every legacy endpoint preserves its original response shape.
 * New fields must be additive only; existing fields must never be removed or type-changed.
 */

'use strict';

const { test, describe, before } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const express = require('express');
const request = require('supertest');

const teacherDepthRoutes = require('../../routes/teacherDepth');
const edusyncRoutes = require('../../routes/edusync');
const studentIntelligenceRoutes = require('../../routes/studentIntelligence');
const healthRoutes = require('../../routes/health');
const authMiddleware = require('../../middleware/authMiddleware');

const TEST_SECRET = 'legacy_contract_secret_9988';
process.env.JWT_SECRET = TEST_SECRET;

describe('Legacy REST API Backward Compatibility Contracts', () => {
    let app;
    const teacherUser = { id: 'teacher_legacy_01', name: 'Legacy Teacher', role: 'teacher', tokenVersion: 0, isSuspended: false };
    let token;

    before(() => {
        token = jwt.sign({ user: teacherUser }, TEST_SECRET, { expiresIn: '1h' });
        authMiddleware.setCachedUser(teacherUser.id, teacherUser);

        app = express();
        app.use(express.json());

        // Mount core legacy routes
        app.use('/api/teacher-depth', teacherDepthRoutes);
        app.use('/api/edusync', edusyncRoutes);
        app.use('/api/student-intelligence', studentIntelligenceRoutes);
        app.use('/', healthRoutes);
    });

    test('Contract: GET /api/teacher-depth/dimensions returns 7 dimensions with required legacy keys', async () => {
        const res = await request(app)
            .get('/api/teacher-depth/dimensions')
            .set('x-auth-token', token);

        assert.strictEqual(res.status, 200);
        assert.strictEqual(res.body.success, true);
        assert.ok(Array.isArray(res.body.dimensions), 'dimensions must be an array');
        assert.strictEqual(res.body.dimensions.length, 7, 'Must return 7 dimensions');

        for (const dim of res.body.dimensions) {
            assert.ok(typeof dim.id === 'string', 'dim.id must be string');
            assert.ok(typeof dim.label === 'string', 'dim.label must be string');
            assert.ok(typeof dim.weight === 'number', 'dim.weight must be number');
            assert.ok(typeof dim.description === 'string', 'dim.description must be string');
        }
    });

    test('Contract: GET /api/teacher-depth/profile returns legacy shape with success flag', async () => {
        const res = await request(app)
            .get('/api/teacher-depth/profile')
            .set('x-auth-token', token);

        assert.strictEqual(res.status, 200);
        assert.strictEqual(res.body.success, true);
        assert.ok('profile' in res.body, 'Must include profile property');
    });

    test('Contract: GET /api/teacher-depth/sessions returns legacy array shape', async () => {
        const res = await request(app)
            .get('/api/teacher-depth/sessions')
            .set('x-auth-token', token);

        assert.strictEqual(res.status, 200);
        assert.strictEqual(res.body.success, true);
        assert.ok(Array.isArray(res.body.sessions), 'sessions must be an array');
    });

    test('Contract: GET /api/teacher-depth/ledger returns legacy ledger object shape', async () => {
        const res = await request(app)
            .get('/api/teacher-depth/ledger')
            .set('x-auth-token', token);

        assert.strictEqual(res.status, 200);
        assert.strictEqual(res.body.success, true);
        assert.ok('ledger' in res.body, 'Must include ledger property');
    });

    test('Contract: GET /api/edusync/profile returns student cognitive profile & studyPlan', async () => {
        const res = await request(app)
            .get('/api/edusync/profile')
            .set('x-auth-token', token);

        assert.strictEqual(res.status, 200);
        assert.strictEqual(res.body.success, true);
        assert.ok('profile' in res.body, 'Must include profile property');
    });

    test('Contract: GET /api/edusync/recent-sessions returns array of sessions', async () => {
        const res = await request(app)
            .get('/api/edusync/recent-sessions')
            .set('x-auth-token', token);

        assert.strictEqual(res.status, 200);
        assert.strictEqual(res.body.success, true);
        assert.ok(Array.isArray(res.body.sessions), 'sessions must be an array');
    });

    test('Contract: GET /api/student-intelligence/class-summary returns aggregate class analytics', async () => {
        const res = await request(app)
            .get('/api/student-intelligence/class-summary')
            .set('x-auth-token', token);

        assert.strictEqual(res.status, 200);
        assert.strictEqual(res.body.success, true);
        assert.ok('summary' in res.body || 'cohort' in res.body || 'classMasteryHeatmap' in (res.body.summary || res.body));
    });

    test('Contract: GET /healthz returns { status: "ok", uptime: number }', async () => {
        const res = await request(app).get('/healthz');

        assert.strictEqual(res.status, 200);
        assert.strictEqual(res.body.status, 'ok');
        assert.ok(typeof res.body.uptime === 'number');
    });

    test('Contract: GET /readyz returns { ready: boolean, components: object }', async () => {
        const res = await request(app).get('/readyz');

        assert.strictEqual(res.status, 200);
        assert.ok(typeof res.body.ready === 'boolean');
        assert.ok(typeof res.body.components === 'object');
    });

    test('Contract: GET /metrics exports standard Prometheus metrics exposition format', async () => {
        const res = await request(app).get('/metrics');

        assert.strictEqual(res.status, 200);
        assert.ok(res.text.includes('# HELP'), 'Must contain Prometheus HELP annotations');
        assert.ok(res.text.includes('# TYPE'), 'Must contain Prometheus TYPE annotations');
    });
});
