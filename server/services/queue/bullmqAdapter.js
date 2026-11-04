/**
 * server/services/queue/bullmqAdapter.js
 *
 * BullMQ Distributed Queue Adapter for Multi-Instance Production Scale.
 * Implements the JobQueue interface with Redis backing via BullMQ.
 * 
 * When QUEUE_BACKEND=bullmq and Redis is connected, jobs are distributed
 * across worker processes with persistent Redis DLQs and retries.
 * If Redis is unavailable or unconfigured, falls back cleanly to the
 * local in-memory JobQueue with explicit horizontal scaling warnings.
 */

'use strict';

const EventEmitter = require('events');
const { Queue, Worker, QueueEvents } = require('bullmq');
const IORedis = require('ioredis');
const { JobQueue: InMemoryJobQueue, JOB_STATES } = require('./jobQueue');

class BullMQAdapter {
    constructor(options = {}) {
        this.queueName = options.queueName || 'edusync-jobs';
        this.redisUrl = options.redisUrl || process.env.REDIS_URL || 'redis://127.0.0.1:6379';
        this.backend = process.env.QUEUE_BACKEND || 'memory';
        this.events = new EventEmitter();
        this.events.setMaxListeners(200);

        this.inMemoryFallback = new InMemoryJobQueue();
        this.isRedisMode = false;
        this.queue = null;
        this.workers = new Map();

        if (this.backend === 'bullmq') {
            this._initBullMQ();
        } else {
            console.warn('[QUEUE] QUEUE_BACKEND=memory. Using in-memory JobQueue.');
            console.warn('[QUEUE] ⚠️ ARCHITECTURAL LIMITATION: In-memory queues cannot scale horizontally across multi-instance clusters.');
        }
    }

    _initBullMQ() {
        try {
            this.redisConnection = new IORedis(this.redisUrl, {
                maxRetriesPerRequest: null,
                enableReadyCheck: false,
                lazyConnect: true
            });

            this.redisConnection.on('error', (err) => {
                console.warn('[QUEUE] Redis connection warning:', err.message);
                if (!this.isRedisMode) {
                    console.warn('[QUEUE] Redis offline. Operating with in-memory queue fallback.');
                }
            });

            this.queue = new Queue(this.queueName, { connection: this.redisConnection });
            this.queueEvents = new QueueEvents(this.queueName, { connection: this.redisConnection });

            // Forward QueueEvents to our internal EventEmitter
            this.queueEvents.on('progress', ({ jobId, data }) => {
                const stage = data?.stage || 'PROCESSING';
                const pct = data?.pct || 0;
                this.events.emit(`job:${jobId}:stage`, { stage, pct });
                this.events.emit(`job:${jobId}:update`, { status: JOB_STATES.RUNNING, stage, progressPct: pct });
            });

            this.queueEvents.on('completed', ({ jobId, returnvalue }) => {
                this.events.emit(`job:${jobId}:done`, { jobId, result: returnvalue });
                this.events.emit(`job:${jobId}:update`, { status: JOB_STATES.COMPLETED, stage: 'COMPLETED', progressPct: 100, result: returnvalue });
            });

            this.queueEvents.on('failed', ({ jobId, failedReason }) => {
                this.events.emit(`job:${jobId}:error`, { jobId, message: failedReason, code: 'JOB_EXECUTION_FAILED', dlq: true });
                this.events.emit(`job:${jobId}:update`, { status: JOB_STATES.FAILED, stage: 'FAILED', error: failedReason });
            });

            this.isRedisMode = true;
            console.log(`[QUEUE] BullMQ distributed queue initialized on ${this.redisUrl} (Queue: ${this.queueName})`);
        } catch (err) {
            console.warn('[QUEUE] Failed to initialize BullMQ:', err.message, '-> falling back to in-memory queue.');
            this.isRedisMode = false;
        }
    }

    async addJob(type, payload, options = {}) {
        if (!this.isRedisMode || !this.queue) {
            return this.inMemoryFallback.addJob(type, payload, options);
        }

        try {
            const bullJob = await this.queue.add(type, payload, {
                attempts: options.maxRetries ?? 3,
                backoff: {
                    type: 'exponential',
                    delay: 1000
                },
                removeOnComplete: { count: 1000 },
                removeOnFail: { count: 5000 }
            });

            const jobId = bullJob.id;
            return {
                jobId,
                pollUrl: `/api/jobs/${jobId}`,
                streamUrl: `/api/jobs/${jobId}/stream`
            };
        } catch (err) {
            console.warn('[QUEUE] BullMQ addJob failed, routing to in-memory fallback:', err.message);
            return this.inMemoryFallback.addJob(type, payload, options);
        }
    }

    async getJob(jobId) {
        if (!this.isRedisMode || !this.queue) {
            return this.inMemoryFallback.getJob(jobId);
        }

        try {
            const bullJob = await this.queue.getJob(jobId);
            if (!bullJob) return null;

            const state = await bullJob.getState();
            let status = JOB_STATES.QUEUED;
            if (state === 'active') status = JOB_STATES.RUNNING;
            if (state === 'completed') status = JOB_STATES.COMPLETED;
            if (state === 'failed') status = JOB_STATES.FAILED;

            return {
                id: bullJob.id,
                type: bullJob.name,
                payload: bullJob.data,
                status,
                progressPct: bullJob.progress || 0,
                result: bullJob.returnvalue || null,
                error: bullJob.failedReason || null,
                attempts: bullJob.attemptsMade,
                createdAt: new Date(bullJob.timestamp)
            };
        } catch (_) {
            return this.inMemoryFallback.getJob(jobId);
        }
    }

    updateJobProgress(jobId, stage, pct) {
        this.inMemoryFallback.updateJobProgress(jobId, stage, pct);
        this.events.emit(`job:${jobId}:stage`, { stage, pct });
        this.events.emit(`job:${jobId}:update`, { status: JOB_STATES.RUNNING, stage, progressPct: pct });
    }

    completeJob(jobId, result = {}) {
        this.inMemoryFallback.completeJob(jobId, result);
        this.events.emit(`job:${jobId}:done`, { jobId, result });
    }

    async failJob(jobId, err) {
        return this.inMemoryFallback.failJob(jobId, err);
    }

    registerWorker(type, handlerFn) {
        this.inMemoryFallback.registerWorker(type, handlerFn);

        if (this.isRedisMode && this.redisConnection) {
            try {
                const worker = new Worker(this.queueName, async (bullJob) => {
                    if (bullJob.name === type) {
                        return await handlerFn(bullJob, {
                            setProgress: (stage, pct) => bullJob.updateProgress({ stage, pct }),
                            complete: (res) => res
                        });
                    }
                }, { connection: this.redisConnection });

                this.workers.set(type, worker);
            } catch (err) {
                console.warn(`[QUEUE] Could not register BullMQ worker for ${type}:`, err.message);
            }
        }
    }

    getEvents() {
        return this.events;
    }

    getDLQ() {
        return this.inMemoryFallback.getDLQ();
    }

    async clear() {
        this.inMemoryFallback.clear();
        if (this.queue) {
            try { await this.queue.drain(); } catch (_) {}
        }
    }
}

module.exports = {
    BullMQAdapter,
    JOB_STATES
};

