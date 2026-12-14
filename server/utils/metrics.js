/**
 * server/utils/metrics.js
 * 
 * Prometheus Metrics Instrumentation using prom-client.
 */

'use strict';

const client = require('prom-client');

const register = new client.Registry();

// Enable default system metrics (cpu, memory, event loop)
client.collectDefaultMetrics({ register });

// 1. HTTP Requests Total
const httpRequestsTotal = new client.Counter({
    name: 'edusync_http_requests_total',
    help: 'Total number of HTTP requests processed by EduSync',
    labelNames: ['method', 'route', 'status'],
    registers: [register]
});

// 2. HTTP Request Duration Seconds
const httpRequestDurationSeconds = new client.Histogram({
    name: 'edusync_http_request_duration_seconds',
    help: 'Duration of HTTP requests in seconds',
    labelNames: ['method', 'route', 'status'],
    buckets: [0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
    registers: [register]
});

// 3. LLM Requests Total
const llmRequestsTotal = new client.Counter({
    name: 'edusync_llm_requests_total',
    help: 'Total number of LLM gateway requests',
    labelNames: ['provider', 'model', 'status'],
    registers: [register]
});

// 4. LLM Tokens Total
const llmTokensTotal = new client.Counter({
    name: 'edusync_llm_tokens_total',
    help: 'Total tokens consumed across LLM providers',
    labelNames: ['provider', 'model', 'type'],
    registers: [register]
});

// 5. LLM Latency Seconds
const llmLatencySeconds = new client.Histogram({
    name: 'edusync_llm_latency_seconds',
    help: 'Latency of LLM calls in seconds',
    labelNames: ['provider', 'model'],
    registers: [register]
});

// 6. Mastery Recomputations Total
const masteryRecomputationsTotal = new client.Counter({
    name: 'edusync_mastery_recomputations_total',
    help: 'Total number of concept mastery state recomputations',
    labelNames: ['status'], // success | conflict
    registers: [register]
});

// 7. Active Classroom Sessions
const activeSessionsGauge = new client.Gauge({
    name: 'edusync_active_sessions',
    help: 'Current count of active live classroom sessions',
    registers: [register]
});

// 8. Circuit Breaker State (0=closed, 1=half_open, 2=open)
const circuitBreakerStateGauge = new client.Gauge({
    name: 'edusync_circuit_breaker_state',
    help: 'State of LLM provider circuit breakers (0=closed, 1=half_open, 2=open)',
    labelNames: ['provider'],
    registers: [register]
});

// 9. Mode-Isolated Pipeline Execution Counter
const edusyncModeExecutionsTotal = new client.Counter({
    name: 'edusync_mode_executions_total',
    help: 'Total EduSync pipeline executions broken down by strictly isolated selected mode',
    labelNames: ['mode', 'streaming'],
    registers: [register]
});

// 10. Streaming Time to First Token (TTFT)
const edusyncTtftSeconds = new client.Histogram({
    name: 'edusync_ttft_seconds',
    help: 'Time to first token in seconds for EduSync responses',
    labelNames: ['mode'],
    buckets: [0.1, 0.25, 0.5, 1, 2, 4, 8],
    registers: [register]
});

function httpMetricsMiddleware(req, res, next) {
    const start = process.hrtime.bigint();
    res.on('finish', () => {
        const durationSec = Number(process.hrtime.bigint() - start) / 1e9;
        const route = req.route ? req.route.path : req.path;
        const status = String(res.statusCode);

        httpRequestsTotal.inc({ method: req.method, route, status });
        httpRequestDurationSeconds.observe({ method: req.method, route, status }, durationSec);
    });
    next();
}

module.exports = {
    register,
    httpRequestsTotal,
    httpRequestDurationSeconds,
    llmRequestsTotal,
    llmTokensTotal,
    llmLatencySeconds,
    masteryRecomputationsTotal,
    activeSessionsGauge,
    circuitBreakerStateGauge,
    edusyncModeExecutionsTotal,
    edusyncTtftSeconds,
    httpMetricsMiddleware
};

