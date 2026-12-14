/**
 * server/test/unit/edusyncModeIsolation.test.js
 *
 * Comprehensive Verification Suite for EduSync v4:
 *  1. Strict Mode Isolation ('chatgpt' | 'live_teacher' | 'practice') via REST + SSE
 *  2. Zero background/cross-mode LLM execution & explicit /mode/switch caching
 *  3. Context-aware multi-turn follow-up tracking (BFS -> example -> queue ops w/ skipped classifier)
 *  4. Dynamic domain-independence verification across 10 academic subjects
 *  5. Live SSE streaming events (meta, chunk, done) + TTFT tracking
 *  6. Session authorization guard (403 across user isolation)
 */

'use strict';

const { test, describe, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');
const request = require('supertest');

const LlmGateway = require('../../services/llm/gateway');
const { analyzeQuery, isContextualFollowUp } = require('../../services/edusyncDomainIntel');
const { getRelevantFreePortals } = require('../../services/edusyncResourceRetriever');
const edusyncRoutes = require('../../routes/edusync');

function makeTestApp() {
    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use('/api/edusync', edusyncRoutes);
    return app;
}

describe('EduSync v4 Strict Mode Isolation, Streaming & Domain Intelligence Suite', () => {
    let origExecute;
    let origStream;
    let origJwtSecret;
    let recordedCalls = [];

    beforeEach(() => {
        origExecute = LlmGateway.executePrompt;
        origStream = LlmGateway.streamPrompt;
        origJwtSecret = process.env.JWT_SECRET;
        process.env.JWT_SECRET = process.env.JWT_SECRET || 'edusync_v4_test_secret';
        recordedCalls = [];

        LlmGateway.executePrompt = async ({ prompt, systemPrompt, jsonMode }) => {
            recordedCalls.push({ kind: 'execute', systemPrompt: String(systemPrompt || ''), prompt: String(prompt || ''), jsonMode: Boolean(jsonMode) });

            if (jsonMode && /Classify this student learning query/i.test(systemPrompt || '')) {
                const lower = String(prompt || '').toLowerCase();
                let domain = 'Computer Science';
                let subject = 'Algorithms';
                let topic = 'General Concept';
                let includeCode = false;
                let includeMath = false;
                let vType = 'mermaid';

                if (lower.includes('newton')) { domain = 'Physics'; subject = 'Classical Mechanics'; topic = "Newton's Second Law"; includeMath = true; vType = 'chart'; }
                else if (lower.includes('photosynthesis')) { domain = 'Biology'; subject = 'Plant Physiology'; topic = 'Photosynthesis'; vType = 'mermaid'; }
                else if (lower.includes('regression')) { domain = 'Mathematics & AI'; subject = 'Statistics'; topic = 'Linear Regression'; includeCode = true; includeMath = true; vType = 'chart'; }
                else if (lower.includes('cyber')) { domain = 'Cybersecurity'; subject = 'Information Security'; topic = 'Types of Cyber Attacks'; vType = 'mermaid'; }
                else if (lower.includes('bfs') || lower.includes('breadth-first')) { domain = 'Computer Science'; subject = 'Graph Algorithms'; topic = 'Breadth-First Search (BFS)'; includeCode = true; vType = 'algo_steps'; }
                else if (lower.includes('recursion')) { domain = 'Computer Science'; subject = 'DSA'; topic = 'Recursion'; includeCode = true; vType = 'algo_steps'; }

                return {
                    tier: 'mock:classifier',
                    usage: { promptTokens: 45, completionTokens: 65, totalTokens: 110 },
                    text: JSON.stringify({
                        domain,
                        subject,
                        topic,
                        specificConcept: topic,
                        intent: 'conceptual_understanding',
                        explanationLevel: 'intermediate',
                        teachingApproach: ['intuition', 'worked_example'],
                        visualStrategy: { needed: true, type: vType, rationale: 'Concept structure' },
                        includeCode,
                        includeMath,
                        needsRetrieval: false,
                        searchQueries: [topic]
                    })
                };
            }

            if (jsonMode && /Interactive Spoken Classroom Faculty|Live Classroom Faculty/i.test(systemPrompt || '')) {
                return {
                    tier: 'mock:live_teacher',
                    usage: { promptTokens: 120, completionTokens: 210, totalTokens: 330 },
                    text: JSON.stringify({
                        topic: 'Photosynthesis',
                        stages: [
                            { id: 'intuition', title: 'Sunlight Capture', pedagogy: 'Biology', voiceNarration: 'Plants convert light energy into chemical energy inside chloroplasts.', content: { overview: 'Occurs inside chloroplast thylakoids and stroma.', keyPoints: ['Light-dependent stage splits water'] } },
                            { id: 'visual', title: 'Reaction Cycle', pedagogy: 'Visual', voiceNarration: 'Follow CO2 fixation in the Calvin cycle.', content: { overview: 'Reaction balanced equation: $6CO_2 + 6H_2O \\to C_6H_{12}O_6 + 6O_2$', mermaidCode: 'flowchart LR\nLight --> ATP --> CalvinCycle --> Glucose' } }
                        ]
                    })
                };
            }

            if (jsonMode && /Active-Recall|Diagnostic Practice/i.test(systemPrompt || '')) {
                return {
                    tier: 'mock:practice',
                    usage: { promptTokens: 110, completionTokens: 190, totalTokens: 300 },
                    text: JSON.stringify({
                        topic: "Newton's Second Law",
                        conceptPrimer: 'Net external force equals mass times acceleration: $F_{\\text{net}} = ma$.',
                        questions: [
                            { id: 'q1', question: 'If net force doubles at constant mass, acceleration:', options: ['Doubles', 'Halves', 'Stays constant', 'Quadruples'], correctIndex: 0, explanation: 'By $a = F/m$, $a$ scales linearly with $F$.', hints: ['Check proportionality', 'Hold m constant', 'a = F / m'] },
                            { id: 'q2', question: 'SI unit of Force (Newton) equals:', options: ['kg*m/s^2', 'kg*m/s', 'm/s^2', 'J/s'], correctIndex: 0, explanation: '$[m][a] = \\text{kg} \\cdot \\text{m}/\\text{s}^2$.', hints: ['Multiply mass and acceleration units', 'Mass is kg', 'a is m/s^2'] },
                            { id: 'q3', question: 'If mass doubles for same net force, acceleration:', options: ['Halves', 'Doubles', 'Becomes zero', 'Triples'], correctIndex: 0, explanation: '$a$ is inversely proportional to mass.', hints: ['Divide by larger m', 'Inverse proportion', '1/2'] }
                        ]
                    })
                };
            }

            return {
                tier: 'mock:chatgpt',
                usage: { promptTokens: 90, completionTokens: 140, totalTokens: 230 },
                text: `Structured adaptive explanation answering: ${String(prompt || '').slice(0, 80)}. Here are step details with key insight and clarity.`
            };
        };

        LlmGateway.streamPrompt = async ({ prompt }, onDelta) => {
            recordedCalls.push({ kind: 'stream', prompt: String(prompt || '') });
            const chunks = ['Breadth-First Search ', 'uses a **FIFO queue** ', 'to traverse vertices level by level.'];
            for (const c of chunks) {
                if (onDelta) onDelta(c);
            }
            return {
                text: chunks.join(''),
                tier: 'mock:stream',
                ttftMs: 12,
                totalLatencyMs: 28,
                usage: { promptTokens: 60, completionTokens: 30, totalTokens: 90 }
            };
        };
    });

    afterEach(() => {
        LlmGateway.executePrompt = origExecute;
        LlmGateway.streamPrompt = origStream;
        process.env.JWT_SECRET = origJwtSecret;
    });

    test('1. ChatGPT mode executes ONLY executeChatGptPipeline and skips live_teacher & practice completely', async () => {
        const app = makeTestApp();
        const res = await request(app)
            .post('/api/edusync/learn')
            .send({ query: 'Explain Recursion clearly', mode: 'chatgpt' });

        assert.strictEqual(res.status, 200);
        assert.strictEqual(res.body.selectedMode, 'chatgpt');
        assert.strictEqual(res.body.executionAudit.executedMode, 'chatgpt');
        assert.deepStrictEqual(res.body.executionAudit.skippedModes, ['live_teacher', 'practice']);
        assert.ok(typeof res.body.answer === 'string' && res.body.answer.length > 20);
        assert.strictEqual(res.body.curriculum, undefined);
        assert.strictEqual(res.body.questions, undefined);

        // Verify zero calls hit live_teacher or practice system prompts
        const leakedPrompts = recordedCalls.filter(c => /Classroom Faculty|Diagnostic Practice/i.test(c.systemPrompt || ''));
        assert.strictEqual(leakedPrompts.length, 0);
        assert.strictEqual(recordedCalls.length, 2); // 1 dynamic domain classifier + 1 ChatGPT response
    });

    test('2. Live Teacher mode executes ONLY live_teacher pipeline without bundling practice MCQs', async () => {
        const app = makeTestApp();
        const res = await request(app)
            .post('/api/edusync/learn')
            .send({ query: 'Explain Photosynthesis', mode: 'live_teacher' });

        assert.strictEqual(res.status, 200);
        assert.strictEqual(res.body.selectedMode, 'live_teacher');
        assert.strictEqual(res.body.executionAudit.executedMode, 'live_teacher');
        assert.deepStrictEqual(res.body.executionAudit.skippedModes, ['chatgpt', 'practice']);
        assert.ok(Array.isArray(res.body.curriculum?.stages) && res.body.curriculum.stages.length >= 2);
        assert.strictEqual(res.body.questions, undefined);
        assert.strictEqual(res.body.answer, undefined);

        const leakedPractice = recordedCalls.filter(c => /Diagnostic Practice/i.test(c.systemPrompt || ''));
        assert.strictEqual(leakedPractice.length, 0);
    });

    test('3. Practice mode executes ONLY practice pipeline cleanly', async () => {
        const app = makeTestApp();
        const res = await request(app)
            .post('/api/edusync/learn')
            .send({ query: "Explain Newton's Second Law", mode: 'practice', questionCount: 3 });

        assert.strictEqual(res.status, 200);
        assert.strictEqual(res.body.selectedMode, 'practice');
        assert.strictEqual(res.body.executionAudit.executedMode, 'practice');
        assert.deepStrictEqual(res.body.executionAudit.skippedModes, ['chatgpt', 'live_teacher']);
        assert.strictEqual(res.body.questions.length, 3);
        assert.ok(res.body.conceptPrimer.includes('F_'));
        assert.strictEqual(res.body.curriculum, undefined);
    });

    test('4. Explicit /mode/switch executes only requested mode and caches previously executed modes', async () => {
        const app = makeTestApp();
        const initRes = await request(app)
            .post('/api/edusync/learn')
            .send({ query: "Newton's Second Law", mode: 'chatgpt' });

        const sid = initRes.body.sessionId;
        recordedCalls = [];

        // Explicit switch to practice
        const swPractice = await request(app)
            .post('/api/edusync/mode/switch')
            .send({ sessionId: sid, targetMode: 'practice', questionCount: 3 });

        assert.strictEqual(swPractice.status, 200);
        assert.strictEqual(swPractice.body.selectedMode, 'practice');
        assert.strictEqual(swPractice.body.mode, 'practice');
        assert.strictEqual(Boolean(swPractice.body.executionAudit.cached), false);
        assert.strictEqual(swPractice.body.questions.length, 3);
        assert.strictEqual(swPractice.body.curriculum, undefined);

        // Explicit switch BACK to chatgpt -> MUST serve cached result with ZERO LLM calls
        recordedCalls = [];
        const swBack = await request(app)
            .post('/api/edusync/mode/switch')
            .send({ sessionId: sid, targetMode: 'chatgpt' });

        assert.strictEqual(swBack.status, 200);
        assert.strictEqual(swBack.body.selectedMode, 'chatgpt');
        assert.strictEqual(swBack.body.executionAudit.cached, true);
        assert.strictEqual(swBack.body.executionAudit.llmCalls, 0);
        assert.strictEqual(recordedCalls.length, 0);
    });

    test('5. Contextual follow-ups skip redundant domain classifier and preserve BFS history', async () => {
        const bfsCtx = { domain: 'Computer Science', subject: 'Algorithms', topic: 'BFS' };
        assert.strictEqual(isContextualFollowUp('Give me an example', bfsCtx), true);
        assert.strictEqual(isContextualFollowUp('Explain the queue operations', bfsCtx), true);
        assert.strictEqual(isContextualFollowUp('Explain Quantum Entanglement', bfsCtx), false);
        assert.strictEqual(isContextualFollowUp('Give me an example'), false);

        const app = makeTestApp();
        const startRes = await request(app)
            .post('/api/edusync/learn')
            .send({ query: 'Explain BFS', mode: 'chatgpt' });
        const sid = startRes.body.sessionId;

        recordedCalls = [];
        const follow1 = await request(app)
            .post('/api/edusync/doubt')
            .send({ sessionId: sid, topic: 'BFS', doubt: 'Give me an example', mode: 'chatgpt' });

        assert.strictEqual(follow1.status, 200);
        assert.strictEqual(follow1.body.executionAudit.executedMode, 'chatgpt');
        assert.strictEqual(follow1.body.executionAudit.skippedClassification, true);
        assert.strictEqual(recordedCalls.length, 1); // ZERO classifier call!

        recordedCalls = [];
        const follow2 = await request(app)
            .post('/api/edusync/doubt')
            .send({ sessionId: sid, topic: 'BFS', doubt: 'Explain the queue operations', mode: 'chatgpt' });

        assert.strictEqual(follow2.status, 200);
        assert.strictEqual(follow2.body.executionAudit.skippedClassification, true);
        // Conversation history should carry prior turns cleanly
        assert.ok(recordedCalls[0].systemPrompt.includes('RECENT CONVERSATION IN THIS SESSION'));
        assert.ok(recordedCalls[0].systemPrompt.includes('Give me an example'));
    });

    test('6. Live SSE streaming endpoint streams meta, token chunks, and done payload with TTFT', async () => {
        const app = makeTestApp();
        const res = await request(app)
            .post('/api/edusync/learn/stream')
            .send({ query: 'Explain BFS', mode: 'chatgpt' });

        assert.strictEqual(res.status, 200);
        assert.match(res.headers['content-type'], /text\/event-stream/);
        assert.ok(res.text.includes('event: meta'));
        assert.ok(res.text.includes('event: chunk'));
        assert.ok(res.text.includes('FIFO queue'));
        assert.ok(res.text.includes('event: done'));
        assert.ok(res.text.includes('"executedMode":"chatgpt"'));
    });

    test('7. Dynamic domain intelligence covers 10+ academic fields & selects free educational portals', async () => {
        const queries = [
            { q: 'Explain Recursion', expectedPortal: null },
            { q: "Explain Newton's Second Law", expectedPortal: 'OpenStax' },
            { q: 'Explain Photosynthesis', expectedPortal: 'Khan Academy' },
            { q: 'Explain Linear Regression', expectedPortal: null },
            { q: 'Explain Chemical Bonding', expectedPortal: 'PhET' },
            { q: 'Types of Cyber Attacks', expectedPortal: null },
            { q: 'Explain Supply and Demand Equilibrium', expectedPortal: null },
            { q: 'Explain Integration by Parts in Calculus', expectedPortal: 'Desmos' },
            { q: 'Compare TCP vs UDP in Computer Networks', expectedPortal: null },
            { q: 'Explain Relational Database Normalization 3NF', expectedPortal: 'MDN' }
        ];

        for (const item of queries) {
            const analysis = await analyzeQuery(item.q, { level: 'intermediate' });
            assert.ok(analysis.domain && analysis.domain.length > 2, `Missing domain for ${item.q}`);
            assert.ok(analysis.topic && analysis.topic.length > 2, `Missing topic for ${item.q}`);
            const portals = getRelevantFreePortals(analysis);
            assert.ok(Array.isArray(portals) && portals.length >= 1, `Should return free portal links for ${item.q}`);
        }
    });

    test('8. Session authorization rejects unauthorized access with 403 Forbidden', async () => {
        const app = makeTestApp();
        const tokenA = jwt.sign({ user: { id: 'student_alpha', role: 'student' } }, process.env.JWT_SECRET);
        const tokenB = jwt.sign({ user: { id: 'student_beta', role: 'student' } }, process.env.JWT_SECRET);

        const created = await request(app)
            .post('/api/edusync/learn')
            .set('Authorization', `Bearer ${tokenA}`)
            .send({ query: 'Explain BFS', mode: 'chatgpt' });
        assert.strictEqual(created.status, 200);
        const sid = created.body.sessionId;

        // Owner access allowed
        const ownerRead = await request(app)
            .get(`/api/edusync/session/${sid}`)
            .set('Authorization', `Bearer ${tokenA}`);
        assert.strictEqual(ownerRead.status, 200);

        // Unauthorized user blocked with 403
        const intruderRead = await request(app)
            .get(`/api/edusync/session/${sid}`)
            .set('Authorization', `Bearer ${tokenB}`);
        assert.strictEqual(intruderRead.status, 403);

        const intruderSwitch = await request(app)
            .post('/api/edusync/mode/switch')
            .set('Authorization', `Bearer ${tokenB}`)
            .send({ sessionId: sid, targetMode: 'practice' });
        assert.strictEqual(intruderSwitch.status, 403);
    });
});
