/**
 * server/routes/health.js
 * 
 * Liveness (/healthz), Readiness (/readyz), and Prometheus Metrics (/metrics).
 */

'use strict';

const express = require('express');
const router = express.Router();
const { isDatabaseAvailable } = require('../repositories/dbStatus');
const { register } = require('../utils/metrics');
const { circuitBreakers } = require('../services/llm/gateway');

// 1. Liveness Probe
router.get('/healthz', (_req, res) => {
    return res.status(200).json({
        status: 'ok',
        uptime: process.uptime(),
        timestamp: new Date().toISOString()
    });
});

// 2. Readiness Probe
router.get('/readyz', async (_req, res) => {
    const dbOk = await isDatabaseAvailable();
    const groqConfigured = Boolean(process.env.GROQ_API_KEY);
    const geminiConfigured = Boolean(process.env.GEMINI_API_KEY);

    const components = {
        database: dbOk ? 'UP' : 'DEGRADED_FALLBACK',
        storage: 'UP',
        llm_providers: {
            groq: groqConfigured ? 'READY' : 'UNCONFIGURED',
            gemini: geminiConfigured ? 'READY' : 'UNCONFIGURED',
            ollama: 'READY'
        },
        circuit_breakers: {
            groq: circuitBreakers.groq.state,
            gemini: circuitBreakers.gemini.state,
            ollama: circuitBreakers.ollama.state
        }
    };

    // Ready if at least fallback storage is operational and service can process requests
    return res.status(200).json({
        ready: true,
        components,
        timestamp: new Date().toISOString()
    });
});

// 3. Prometheus Metrics Endpoint
router.get('/metrics', async (_req, res) => {
    try {
        res.setHeader('Content-Type', register.contentType);
        const data = await register.metrics();
        return res.send(data);
    } catch (err) {
        return res.status(500).send(err.message);
    }
});

module.exports = router;

