'use strict';

const assert = require('assert');
const EventEmitter = require('events');
const { register } = require('../../utils/metrics');
const healthRouter = require('../../routes/health');
const correlationIdMiddleware = require('../../middleware/correlationId');
const { logger, getModuleLogger } = require('../../utils/logger');

class MockResponse extends EventEmitter {
    constructor() {
        super();
        this.headers = {};
        this.statusCode = 200;
        this.body = null;
    }
    setHeader(k, v) { this.headers[k] = v; }
    status(code) { this.statusCode = code; return this; }
    json(data) { this.body = data; this.emit('finish'); return this; }
    send(data) { this.body = data; this.emit('finish'); return this; }
}

async function testMetricsEndpoint() {
    console.log('[Test 1] Verifying Prometheus Metrics Output...');
    const metricsText = await register.metrics();

    const expectedMetrics = [
        'edusync_http_requests_total',
        'edusync_http_request_duration_seconds',
        'edusync_llm_requests_total',
        'edusync_llm_tokens_total',
        'edusync_llm_latency_seconds',
        'edusync_mastery_recomputations_total',
        'edusync_active_sessions',
        'edusync_circuit_breaker_state'
    ];

    for (const metric of expectedMetrics) {
        assert.ok(metricsText.includes(metric), `Metrics text should declare '${metric}'`);
    }

    console.log(`✓ PASS: All 8 custom Prometheus metrics successfully registered and exported.`);
}

async function testHealthEndpoints() {
    console.log('[Test 2] Verifying /healthz and /readyz Route Handlers...');

    // 1. Test /healthz
    const healthzLayer = healthRouter.stack.find(l => l.route && l.route.path === '/healthz');
    assert.ok(healthzLayer, 'Route /healthz should exist');
    const healthzHandler = healthzLayer.route.stack[0].handle;

    const resHealthz = new MockResponse();
    healthzHandler({}, resHealthz);

    assert.strictEqual(resHealthz.statusCode, 200);
    assert.strictEqual(resHealthz.body.status, 'ok');
    assert.ok(typeof resHealthz.body.uptime === 'number');
    console.log('✓ PASS: /healthz returned 200 OK with process uptime.');

    // 2. Test /readyz
    const readyzLayer = healthRouter.stack.find(l => l.route && l.route.path === '/readyz');
    assert.ok(readyzLayer, 'Route /readyz should exist');
    const readyzHandler = readyzLayer.route.stack[0].handle;

    const resReadyz = new MockResponse();
    await readyzHandler({}, resReadyz);

    assert.strictEqual(resReadyz.statusCode, 200);
    assert.strictEqual(resReadyz.body.ready, true);
    assert.ok(resReadyz.body.components, 'Should contain component status map');
    assert.ok(resReadyz.body.components.database, 'Should report database status');
    assert.ok(resReadyz.body.components.llm_providers, 'Should report LLM provider statuses');
    console.log('✓ PASS: /readyz returned 200 with structured component status map.');
}

async function testCorrelationIdAndLogger() {
    console.log('[Test 3] Verifying Correlation ID Middleware & Logger Format...');

    const req = { headers: {} };
    const res = new MockResponse();
    let nextCalled = false;

    correlationIdMiddleware(req, res, () => { nextCalled = true; });

    assert.strictEqual(nextCalled, true);
    assert.ok(req.id && req.id.length >= 10, 'Correlation ID should be generated');
    assert.strictEqual(res.headers['X-Request-Id'], req.id, 'Header X-Request-Id should match req.id');
    assert.ok(req.log, 'Child logger should be attached to req');

    // Test Module Logger
    const modLogger = getModuleLogger('StudentIntelligence');
    assert.ok(modLogger, 'Module logger created');

    console.log('✓ PASS: Correlation ID correctly injected, returned in headers, and bound to scoped logger.');
}

async function runAllObservabilityTests() {
    console.log('=== Running Observability & Metrics Verification Tests ===');
    await testMetricsEndpoint();
    await testHealthEndpoints();
    await testCorrelationIdAndLogger();
    console.log('=== ALL OBSERVABILITY TESTS PASSED CLEANLY ===');
}

if (require.main === module) {
    runAllObservabilityTests()
        .then(() => process.exit(0))
        .catch(err => {
            console.error('OBSERVABILITY TEST FAILED:', err);
            process.exit(1);
        });
}

module.exports = { runAllObservabilityTests };

