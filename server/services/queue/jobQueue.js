/**
 * server/services/queue/jobQueue.js
 * 
 * Resilient Asynchronous Job Queue for Long-Running Heavy Operations.
 * Supports:
 *  - Transparent In-Memory Queue Fallback when Redis is unavailable
 *  - Exponential Backoff Retries: 1s, 2s, 4s (max 3 retries)
 *  - Dead Letter Queue (DLQ) on terminal failure
 *  - Granular SSE Stage Progress Event Emitter
 */

'use strict';

const EventEmitter = require('events');
const crypto = require('crypto');

class JobEventEmitter extends EventEmitter {}
const jobEvents = new JobEventEmitter();
jobEvents.setMaxListeners(200);

// In-Memory Job Storage
const memoryJobs = new Map();
const deadLetterQueue = [];

const JOB_STATES = Object.freeze({
    QUEUED: 'QUEUED',
    RUNNING: 'RUNNING',
    COMPLETED: 'COMPLETED',
    FAILED: 'FAILED'
});

class JobQueue {
    constructor() {
        this.redisAvailable = false;
        this.isProcessing = false;
        this.activeQueue = [];
    }

    /**
     * Submit a new background job
     */
    async addJob(type, payload, options = {}) {
        const jobId = options.jobId || 'job_' + crypto.randomBytes(8).toString('hex');
        const maxRetries = options.maxRetries ?? 3;

        const job = {
            id: jobId,
            type,
            payload,
            status: JOB_STATES.QUEUED,
            stage: 'QUEUED',
            progressPct: 0,
            attempts: 0,
            maxRetries,
            result: null,
            error: null,
            createdAt: new Date(),
            updatedAt: new Date()
        };

        memoryJobs.set(jobId, job);
        this.activeQueue.push(jobId);

        // Emit queued event
        process.nextTick(() => {
            jobEvents.emit(`job:${jobId}:update`, { status: JOB_STATES.QUEUED, stage: 'QUEUED', progressPct: 0 });
            this.processNext();
        });

        return {
            jobId,
            pollUrl: `/api/jobs/${jobId}`,
            streamUrl: `/api/jobs/${jobId}/stream`
        };
    }

    /**
     * Fetch job state by ID
     */
    getJob(jobId) {
        return memoryJobs.get(jobId) || null;
    }

    /**
     * Update job stage and progress percentage
     */
    updateJobProgress(jobId, stage, pct) {
        const job = memoryJobs.get(jobId);
        if (!job) return;

        job.status = JOB_STATES.RUNNING;
        job.stage = stage;
        job.progressPct = Math.min(100, Math.max(0, pct));
        job.updatedAt = new Date();

        jobEvents.emit(`job:${jobId}:stage`, { stage, pct: job.progressPct });
        jobEvents.emit(`job:${jobId}:update`, { status: job.status, stage, progressPct: job.progressPct });
    }

    /**
     * Mark job as completed
     */
    completeJob(jobId, result = {}) {
        const job = memoryJobs.get(jobId);
        if (!job) return;

        job.status = JOB_STATES.COMPLETED;
        job.stage = 'COMPLETED';
        job.progressPct = 100;
        job.result = result;
        job.updatedAt = new Date();

        jobEvents.emit(`job:${jobId}:done`, {
            jobId,
            resultUrl: result.resultUrl || `/api/jobs/${jobId}/result`,
            result
        });
        jobEvents.emit(`job:${jobId}:update`, { status: job.status, stage: job.stage, progressPct: 100, result });
    }

    /**
     * Fail job with retry backoff or move to DLQ
     */
    async failJob(jobId, err) {
        const job = memoryJobs.get(jobId);
        if (!job) return;

        job.attempts++;
        job.error = err ? (err.message || String(err)) : 'Unknown error';
        job.updatedAt = new Date();

        if (job.attempts <= job.maxRetries) {
            // Exponential backoff: 1s, 2s, 4s (capped for test speed)
            const backoffMs = Math.min(4000, 1000 * Math.pow(2, job.attempts - 1));
            job.status = JOB_STATES.QUEUED;
            job.stage = `RETRYING (Attempt ${job.attempts}/${job.maxRetries})`;
            jobEvents.emit(`job:${jobId}:stage`, { stage: job.stage, pct: job.progressPct });

            setTimeout(() => {
                this.activeQueue.push(jobId);
                this.processNext();
            }, backoffMs);
        } else {
            // Max retries exceeded -> Dead Letter Queue
            job.status = JOB_STATES.FAILED;
            job.stage = 'FAILED';
            deadLetterQueue.push({
                jobId,
                type: job.type,
                payload: job.payload,
                attempts: job.attempts,
                error: job.error,
                failedAt: new Date()
            });

            jobEvents.emit(`job:${jobId}:error`, {
                jobId,
                message: job.error,
                code: 'JOB_EXECUTION_FAILED',
                dlq: true
            });
            jobEvents.emit(`job:${jobId}:update`, { status: job.status, stage: 'FAILED', error: job.error });
        }
    }

    /**
     * Register a worker processor function for job types
     */
    registerWorker(type, handlerFn) {
        if (!this.handlers) this.handlers = new Map();
        this.handlers.set(type, handlerFn);
    }

    /**
     * Internal processor loop
     */
    async processNext() {
        if (this.isProcessing || this.activeQueue.length === 0) return;
        this.isProcessing = true;

        const jobId = this.activeQueue.shift();
        const job = memoryJobs.get(jobId);

        if (!job || job.status === JOB_STATES.COMPLETED || (job.status === JOB_STATES.FAILED && job.attempts > job.maxRetries)) {
            this.isProcessing = false;
            return;
        }

        const handler = this.handlers ? this.handlers.get(job.type) : null;
        if (!handler) {
            this.isProcessing = false;
            return;
        }

        job.status = JOB_STATES.RUNNING;
        job.updatedAt = new Date();

        try {
            await handler(job, {
                setProgress: (stage, pct) => this.updateJobProgress(jobId, stage, pct),
                complete: (res) => this.completeJob(jobId, res)
            });
        } catch (err) {
            await this.failJob(jobId, err);
        } finally {
            this.isProcessing = false;
            if (this.activeQueue.length > 0) {
                process.nextTick(() => this.processNext());
            }
        }
    }

    getEvents() {
        return jobEvents;
    }

    getDLQ() {
        return deadLetterQueue;
    }

    clear() {
        memoryJobs.clear();
        deadLetterQueue.length = 0;
        this.activeQueue = [];
    }
}

const defaultQueue = (process.env.QUEUE_BACKEND === 'bullmq')
    ? new (require('./bullmqAdapter').BullMQAdapter)()
    : new JobQueue();

module.exports = {
    JobQueue,
    defaultQueue,
    JOB_STATES,
    jobEvents
};

