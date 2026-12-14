/**
 * server/test/benchmarks/edusync_v4_eval.js
 *
 * Empirical Research Benchmark for EduSync v4:
 *   1. Before vs After Architecture Comparison:
 *      - Baseline v3 monolithic multi-stage generation vs v4 Mode-Isolated Streaming Pipeline
 *      - Measures Mode Isolation (executed vs skipped modes), TTFT (ms), Total Latency (ms),
 *        LLM API calls, token consumption, and visual strategy suitability.
 *   2. 10-Domain Academic Coverage & Adaptive Teaching Audit
 *   3. Multi-Turn Context-Aware Continuity Audit (BFS -> Example -> Queue Operations)
 *
 * Writes results to `server/test/benchmarks/edusync_v4_benchmark_results.json`.
 */

'use strict';

const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const EduSyncEngine = require('../../services/edusyncEngine');
const EduSyncStorage = require('../../services/edusyncStorage');
const { executeChatGptPipeline, executeModeScopedFollowUp } = require('../../services/edusyncPipelines');

const TEN_DOMAINS = [
    { query: 'Explain recursion clearly', expectedDomainGroup: 'Computer Science' },
    { query: "Explain Newton's second law", expectedDomainGroup: 'Physics' },
    { query: 'Explain photosynthesis', expectedDomainGroup: 'Biology' },
    { query: 'Explain linear regression', expectedDomainGroup: 'Mathematics / AI' },
    { query: 'Explain ionic vs covalent chemical bonding', expectedDomainGroup: 'Chemistry' },
    { query: 'Types of cyber attacks', expectedDomainGroup: 'Cybersecurity' },
    { query: 'Explain supply and demand equilibrium', expectedDomainGroup: 'Economics' },
    { query: 'Explain integration by parts in calculus', expectedDomainGroup: 'Mathematics' },
    { query: 'Compare TCP vs UDP protocols', expectedDomainGroup: 'Computer Networks' },
    { query: 'Explain third normal form (3NF) in databases', expectedDomainGroup: 'Database Systems' }
];

async function runBenchmark() {
    await EduSyncStorage.ready();
    EduSyncEngine.clearMemCurriculumCache();

    console.log('\n=== EduSync v4 Empirical Research & Performance Evaluation ===\n');

    // -------------------------------------------------------------------------
    // PART 1: BEFORE (v3 Monolithic) vs AFTER (v4 Mode-Isolated Streaming)
    // -------------------------------------------------------------------------
    const sampleTopics = ['Types of cyber attacks', 'Explain recursion'];
    const beforeAfterComparisons = [];

    for (const q of sampleTopics) {
        console.log(`[1/3 Before vs After] Benchmarking "${q}"...`);

        // BEFORE: Legacy monolithic multi-stage curriculum builder
        const bStart = Date.now();
        let beforeErr = null;
        let beforeStagesCount = 0;
        try {
            const legacy = await EduSyncEngine.generateCurriculum(q, {}, 'deep_teaching', {
                questionCount: 5,
                language: 'en',
                level: 'intermediate'
            });
            beforeStagesCount = legacy?.curriculum?.stages?.length || 0;
        } catch (err) {
            beforeErr = err.message;
        }
        const beforeTotalMs = Date.now() - bStart;

        // AFTER: Mode-isolated ChatGPT streaming pipeline
        let ttftRecorded = null;
        const aStart = Date.now();
        const afterRes = await executeChatGptPipeline({
            query: q,
            level: 'intermediate',
            language: 'en',
            onChunk: () => {
                if (ttftRecorded === null) ttftRecorded = Date.now() - aStart;
            }
        });
        const afterTotalMs = Date.now() - aStart;

        beforeAfterComparisons.push({
            query: q,
            before: {
                architecture: 'Monolithic 9-Stage Bundled',
                executedPipelines: 3, // Concept + Teacher Stages + Practice MCQs bundled
                stagesGenerated: beforeStagesCount,
                ttftMs: beforeTotalMs, // Blocking wait until entire curriculum completes
                totalLatencyMs: beforeTotalMs,
                error: beforeErr
            },
            after: {
                architecture: 'Mode-Isolated Streaming v4',
                executedMode: afterRes.executionAudit.executedMode,
                skippedModes: afterRes.executionAudit.skippedModes,
                executedPipelines: 1,
                llmCalls: afterRes.executionAudit.llmCalls,
                ttftMs: afterRes.executionAudit.ttftMs ?? ttftRecorded,
                totalLatencyMs: afterRes.executionAudit.totalLatencyMs || afterTotalMs,
                tokens: afterRes.executionAudit.usage?.totalTokens || null,
                identifiedDomain: afterRes.domainAnalysis.domain,
                visualType: afterRes.domainAnalysis.visualStrategy?.type || 'none'
            }
        });
    }

    // -------------------------------------------------------------------------
    // PART 2: 10-DOMAIN ACADEMIC COVERAGE & ADAPTIVE STRATEGY AUDIT
    // -------------------------------------------------------------------------
    console.log('\n[2/3 Domain Coverage] Testing 10 diverse academic domains...');
    const domainResults = [];

    for (const item of TEN_DOMAINS) {
        let localTtft = null;
        const dStart = Date.now();
        const res = await executeChatGptPipeline({
            query: item.query,
            level: 'intermediate',
            language: 'en',
            onChunk: () => {
                if (localTtft === null) localTtft = Date.now() - dStart;
            }
        });
        const ans = res.answer || '';
        const hasLatex = /\$[^$]+\$/.test(ans);
        const hasChart = /```educhart/i.test(ans);
        const hasAlgoTrace = /```edualgo/i.test(ans);
        const hasMermaid = /```mermaid/i.test(ans);
        const hasCodeBlock = /```(?:python|cpp|java|javascript|sql|ts)/i.test(ans);

        domainResults.push({
            query: item.query,
            expectedDomainGroup: item.expectedDomainGroup,
            identifiedDomain: res.domainAnalysis.domain,
            identifiedSubject: res.domainAnalysis.subject,
            visualSelected: res.domainAnalysis.visualStrategy?.type || 'none',
            includeCode: res.domainAnalysis.includeCode,
            includeMath: res.domainAnalysis.includeMath,
            executedMode: res.executionAudit.executedMode,
            skippedModes: res.executionAudit.skippedModes,
            ttftMs: res.executionAudit.ttftMs ?? localTtft,
            totalLatencyMs: res.executionAudit.totalLatencyMs,
            llmCalls: res.executionAudit.llmCalls,
            totalTokens: res.executionAudit.usage?.totalTokens || null,
            citationsCount: (res.citations || []).length,
            portalsCount: (res.freePortals || []).length,
            answerLength: ans.length,
            renderedFeatures: { hasLatex, hasChart, hasAlgoTrace, hasMermaid, hasCodeBlock }
        });
        console.log(
            `  - ${item.query} -> Domain: "${res.domainAnalysis.domain}" | Visual: ${res.domainAnalysis.visualStrategy?.type} | TTFT: ${res.executionAudit.ttftMs ?? localTtft}ms | Total: ${res.executionAudit.totalLatencyMs}ms`
        );
    }

    // -------------------------------------------------------------------------
    // PART 3: CONTEXT-AWARE MULTI-TURN CONVERSATION (BFS -> Example -> Queue)
    // -------------------------------------------------------------------------
    console.log('\n[3/3 Context Continuity] Running 3-turn BFS multi-turn evaluation...');
    const turn1 = await executeChatGptPipeline({
        query: 'Explain BFS (Breadth-First Search)',
        level: 'intermediate',
        language: 'en',
        onChunk: () => {}
    });

    const mockSession = {
        id: 'eval_bfs_ctx',
        topic: turn1.topic,
        selectedMode: 'chatgpt',
        level: 'intermediate',
        language: 'en',
        domainAnalysis: turn1.domainAnalysis,
        modeState: {
            chatgpt: {
                messages: [...turn1.messages],
                lastDomainAnalysis: turn1.domainAnalysis
            }
        }
    };

    const turn2 = await executeModeScopedFollowUp({
        session: mockSession,
        mode: 'chatgpt',
        question: 'Give me an example',
        onChunk: () => {}
    });
    mockSession.modeState.chatgpt.messages.push(
        { role: 'user', text: 'Give me an example' },
        { role: 'ai', text: turn2.answer }
    );

    const turn3 = await executeModeScopedFollowUp({
        session: mockSession,
        mode: 'chatgpt',
        question: 'Explain the queue operations',
        onChunk: () => {}
    });

    const contextCoherence = {
        turn1Topic: turn1.topic,
        turn2SkippedClassifier: turn2.executionAudit.skippedClassification,
        turn2ReferencesBFS: /bfs|breadth[- ]?first|queue|level|node|vertex|graph/i.test(turn2.answer || ''),
        turn2TtftMs: turn2.executionAudit.ttftMs,
        turn3SkippedClassifier: turn3.executionAudit.skippedClassification,
        turn3ReferencesQueueOps: /enqueue|dequeue|queue|fifo|front|pop|append/i.test(turn3.answer || ''),
        turn3TtftMs: turn3.executionAudit.ttftMs
    };

    const avgTtftMs = Math.round(
        domainResults.reduce((acc, d) => acc + (d.ttftMs || 0), 0) / domainResults.length
    );
    const avgLatencyMs = Math.round(
        domainResults.reduce((acc, d) => acc + (d.totalLatencyMs || 0), 0) / domainResults.length
    );

    const report = {
        timestamp: new Date().toISOString(),
        summary: {
            domainsTested: domainResults.length,
            modeIsolationPassRate: domainResults.every(d => d.executedMode === 'chatgpt' && d.skippedModes.length === 2) ? '100%' : 'PARTIAL',
            avgChatGptTtftMs: avgTtftMs,
            avgChatGptTotalLatencyMs: avgLatencyMs,
            contextContinuityPassed: Boolean(
                contextCoherence.turn2SkippedClassifier &&
                contextCoherence.turn2ReferencesBFS &&
                contextCoherence.turn3SkippedClassifier &&
                contextCoherence.turn3ReferencesQueueOps
            )
        },
        beforeAfterComparisons,
        domainResults,
        contextCoherence
    };

    const outPath = path.join(__dirname, 'edusync_v4_benchmark_results.json');
    await fs.promises.writeFile(outPath, JSON.stringify(report, null, 2), 'utf8');
    console.log('\n=== Benchmark Summary ===');
    console.log(JSON.stringify(report.summary, null, 2));
    console.log(`Saved full empirical report to: ${outPath}`);
}

runBenchmark().catch((err) => {
    console.error('Benchmark failed:', err);
    process.exit(1);
});
