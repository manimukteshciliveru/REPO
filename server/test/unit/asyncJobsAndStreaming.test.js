'use strict';

const assert = require('assert');
const EventEmitter = require('events');
const { JobQueue, defaultQueue, JOB_STATES } = require('../../services/queue/jobQueue');
const WhisperPipeline = require('../../services/audio/whisperPipeline');
const jobsRouter = require('../../routes/jobs');

class MockResponse extends EventEmitter {
    constructor() {
        super();
        this.headers = {};
        this.chunks = [];
        this.statusCode = 200;
    }
    setHeader(k, v) { this.headers[k] = v; }
    flushHeaders() {}
    status(code) { this.statusCode = code; return this; }
    json(data) { this.jsonData = data; return this; }
    write(chunk) {
        this.chunks.push(chunk);
        this.emit('data', chunk);
    }
    end() {
        this.emit('end');
    }
}

async function testInMemoryQueueLifecycle() {
    console.log('[Test 1] Verifying In-Memory Queue Lifecycle and State Transitions...');
    const queue = new JobQueue();

    let stageHistory = [];
    queue.getEvents().on('job:test_job_1:stage', (ev) => {
        stageHistory.push(ev);
    });

    queue.registerWorker('SYNTHESIS', async (job, { setProgress, complete }) => {
        setProgress('TRANSCRIBING', 20);
        await new Promise(r => setTimeout(r, 10));
        setProgress('EVALUATING', 60);
        await new Promise(r => setTimeout(r, 10));
        setProgress('GENERATING_MCQS', 85);
        await new Promise(r => setTimeout(r, 10));
        complete({ score: 95, resultUrl: '/results/123' });
    });

    const jobMeta = await queue.addJob('SYNTHESIS', { data: 'test payload' }, { jobId: 'test_job_1' });
    assert.strictEqual(jobMeta.jobId, 'test_job_1');
    assert.strictEqual(jobMeta.pollUrl, '/api/jobs/test_job_1');
    assert.strictEqual(jobMeta.streamUrl, '/api/jobs/test_job_1/stream');

    // Wait for processing to complete
    let attempts = 0;
    let finalJob = null;
    while (attempts < 20) {
        await new Promise(r => setTimeout(r, 15));
        finalJob = queue.getJob('test_job_1');
        if (finalJob && finalJob.status === JOB_STATES.COMPLETED) break;
        attempts++;
    }

    assert.strictEqual(finalJob.status, JOB_STATES.COMPLETED);
    assert.strictEqual(finalJob.progressPct, 100);
    assert.strictEqual(finalJob.result.score, 95);

    // Verify stage transitions in order
    assert.strictEqual(stageHistory[0].stage, 'TRANSCRIBING');
    assert.strictEqual(stageHistory[0].pct, 20);
    assert.strictEqual(stageHistory[1].stage, 'EVALUATING');
    assert.strictEqual(stageHistory[1].pct, 60);
    assert.strictEqual(stageHistory[2].stage, 'GENERATING_MCQS');
    assert.strictEqual(stageHistory[2].pct, 85);

    console.log('✓ PASS: Job progressed QUEUED -> RUNNING -> COMPLETED through all stages.');
}

async function testSSEStreamingEndpoint() {
    console.log('[Test 2] Verifying Server-Sent Events (SSE) Streaming Route Handler...');
    defaultQueue.clear();

    defaultQueue.registerWorker('STREAM_TEST', async (job, { setProgress, complete }) => {
        setProgress('STAGE_A', 30);
        await new Promise(r => setTimeout(r, 10));
        setProgress('STAGE_B', 70);
        await new Promise(r => setTimeout(r, 10));
        complete({ status: 'done_data', resultUrl: '/test/url' });
    });

    const jobMeta = await defaultQueue.addJob('STREAM_TEST', { foo: 'bar' });

    // Find the stream route handler from the router stack
    const streamLayer = jobsRouter.stack.find(l => l.route && l.route.path === '/:id/stream');
    assert.ok(streamLayer, 'Stream route handler should be registered');
    const streamHandler = streamLayer.route.stack[0].handle;

    const mockReq = new EventEmitter();
    mockReq.params = { id: jobMeta.jobId };

    const mockRes = new MockResponse();

    const streamFinished = new Promise(resolve => {
        mockRes.on('end', () => resolve(mockRes.chunks));
    });

    // Invoke SSE stream handler
    streamHandler(mockReq, mockRes);

    const receivedChunks = await streamFinished;
    const fullStream = receivedChunks.join('');

    assert.strictEqual(mockRes.headers['Content-Type'], 'text/event-stream');
    assert.ok(fullStream.includes('event: stage'), 'Should emit stage events');
    assert.ok(fullStream.includes('event: done'), 'Should emit done event');
    assert.ok(fullStream.includes('/test/url'), 'Should contain resultUrl');

    console.log('✓ PASS: SSE stream route handled event-stream protocol and emitted transitions through done cleanly.');
}

async function testWhisperPipelineGrounding() {
    console.log('[Test 3] Verifying Whisper Pipeline & Word-Level Timestamp Grounding...');
    const result = await WhisperPipeline.transcribe('dummy.wav', { mock: true });

    assert.ok(result.text && result.text.length > 20, 'Text transcript generated');
    assert.ok(Array.isArray(result.words), 'Word-level timestamps array returned');
    assert.ok(result.words.length > 5, 'Multiple words present');
    assert.ok(result.words[0].w && typeof result.words[0].start === 'number', 'Word structure valid');
    assert.ok(result.durationSec > 0, 'Duration is positive');

    console.log(`✓ PASS: Whisper pipeline delivered ${result.words.length} grounded word timestamps (duration: ${result.durationSec}s).`);
}

async function runAllAsyncJobTests() {
    console.log('=== Running Async Jobs & Streaming Verification Tests ===');
    await testInMemoryQueueLifecycle();
    await testSSEStreamingEndpoint();
    await testWhisperPipelineGrounding();
    console.log('=== ALL ASYNC JOBS & STREAMING TESTS PASSED CLEANLY ===');
}

if (require.main === module) {
    runAllAsyncJobTests()
        .then(() => process.exit(0))
        .catch(err => {
            console.error('ASYNC JOBS TEST FAILED:', err);
            process.exit(1);
        });
}

module.exports = { runAllAsyncJobTests };
