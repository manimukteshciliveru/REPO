/**
 * server/routes/jobs.js
 * 
 * Async Job Polling & Real-Time SSE Progress Streaming Endpoints.
 * 
 * Routes:
 *  - GET /api/jobs/:id         -> JSON job status poll
 *  - GET /api/jobs/:id/stream  -> SSE event stream with live stage transitions & heartbeat
 */

'use strict';

const express = require('express');
const router = express.Router();
const { defaultQueue, jobEvents, JOB_STATES } = require('../services/queue/jobQueue');

// 1. Poll Job Status
router.get('/:id', async (req, res) => {
    const job = await defaultQueue.getJob(req.params.id);
    if (!job) {
        return res.status(404).json({
            success: false,
            error: `Job with ID '${req.params.id}' not found.`
        });
    }

    return res.json({
        success: true,
        job: {
            id: job.id,
            type: job.type,
            status: job.status,
            stage: job.stage,
            progressPct: job.progressPct,
            result: job.result,
            error: job.error,
            createdAt: job.createdAt,
            updatedAt: job.updatedAt
        }
    });
});

// 2. Real-Time SSE Stream with Heartbeat
router.get('/:id/stream', async (req, res) => {
    const jobId = req.params.id;
    const job = await defaultQueue.getJob(jobId);

    if (!job) {
        return res.status(404).json({
            success: false,
            error: `Job with ID '${jobId}' not found.`
        });
    }

    // Set headers for Server-Sent Events
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    // Initial state event
    res.write(`event: stage\ndata: ${JSON.stringify({ stage: job.stage, pct: job.progressPct })}\n\n`);

    // If job already terminal, emit and close immediately
    if (job.status === JOB_STATES.COMPLETED) {
        res.write(`event: done\ndata: ${JSON.stringify({ resultUrl: job.result?.resultUrl || `/api/jobs/${jobId}/result`, result: job.result })}\n\n`);
        return res.end();
    }
    if (job.status === JOB_STATES.FAILED) {
        res.write(`event: error\ndata: ${JSON.stringify({ message: job.error, code: 'JOB_FAILED' })}\n\n`);
        return res.end();
    }

    // Heartbeat every 15s to keep connections alive through proxies
    const heartbeatTimer = setInterval(() => {
        res.write(': keepalive\n\n');
    }, 15000);

    // Event listeners
    const onStage = (data) => {
        res.write(`event: stage\ndata: ${JSON.stringify(data)}\n\n`);
    };

    const onDone = (data) => {
        res.write(`event: done\ndata: ${JSON.stringify(data)}\n\n`);
        cleanup();
        res.end();
    };

    const onError = (data) => {
        res.write(`event: error\ndata: ${JSON.stringify(data)}\n\n`);
        cleanup();
        res.end();
    };

    jobEvents.on(`job:${jobId}:stage`, onStage);
    jobEvents.on(`job:${jobId}:done`, onDone);
    jobEvents.on(`job:${jobId}:error`, onError);

    function cleanup() {
        clearInterval(heartbeatTimer);
        jobEvents.off(`job:${jobId}:stage`, onStage);
        jobEvents.off(`job:${jobId}:done`, onDone);
        jobEvents.off(`job:${jobId}:error`, onError);
    }

    req.on('close', () => {
        cleanup();
    });
});

module.exports = router;

