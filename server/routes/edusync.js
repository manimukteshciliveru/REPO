/**
 * server/routes/edusync.js
 *
 * Strictly Mode-Isolated, Domain-Independent Personal AI Tutor REST + SSE API.
 * Mount: /api/edusync
 */

'use strict';

const express = require('express');
const router = express.Router();
const crypto = require('crypto');

const { optionalAuth } = require('../middleware/optionalAuth');
const { upload, verifyUploadedFiles } = require('../middleware/uploadMiddleware');
const { llmRateLimiter } = require('../middleware/llmRateLimiter');

const EduSyncEngine = require('../services/edusyncEngine');
const {
    normalizeMode,
    executeIsolatedModePipeline,
    executeModeScopedFollowUp
} = require('../services/edusyncPipelines');
const EduSyncStorage = require('../services/edusyncStorage');
const EduSyncKnowledgeGraph = require('../services/edusyncKnowledgeGraph');
const { extractStudentMaterials, buildStructuredStudyPlan } = require('../services/edusyncMaterialExtractor');
const { classifyDomainProfile } = require('../services/edusyncDomainProfile');

const SpacedRepetitionEngine = require('../services/mastery/spacedRepetitionEngine');
const StudentIntelligenceEngine = require('../services/studentIntelligenceEngine');
const { defaultQueue } = require('../services/queue/jobQueue');
const prisma = require('../lib/prisma');
const { isDatabaseAvailable } = require('../repositories/dbStatus');

router.use(async (_req, _res, next) => {
    try { await EduSyncStorage.ready(); } catch (_) {}
    next();
});

router.use(optionalAuth);

function canAccessSession(session, req) {
    if (!session) return false;
    if (session.isBroadcastPublic) return true;
    const sUid = String(session.userId || '');
    const rUid = String(req.userId || '');
    if (!sUid || sUid === 'guest') return true;
    if (sUid.startsWith('guest_') && rUid.startsWith('guest_')) return true;
    return sUid === rUid;
}

// Background Job Worker Registration
defaultQueue.registerWorker('CURRICULUM_GENERATION', async (job, updateProgress) => {
    const { query, topic, level, questionCount, materialText, studyPlan, mode } = job.payload || {};
    const targetMode = normalizeMode(mode || 'live_teacher');

    await updateProgress('ANALYZING_DOMAIN', 25);
    await updateProgress(`EXECUTING_${targetMode.toUpperCase()}_PIPELINE`, 60);

    const res = await executeIsolatedModePipeline({
        mode: targetMode,
        query: query || topic,
        level: level || 'intermediate',
        questionCount: Number(questionCount) || 5,
        materialText: materialText || '',
        studyPlan: studyPlan || null
    });

    await updateProgress('COMPLETED', 100);
    return {
        ...res,
        resultUrl: `/api/edusync/concept-radar/${encodeURIComponent(res.topic)}`
    };
});

async function resolveMaterialContext({ materialId, materialText, rawQuery, studyPlan, reqUserId }) {
    let resolvedText = typeof materialText === 'string' ? materialText : '';
    let resolvedPlan = studyPlan || null;
    let resolvedTopicHint = '';

    if (materialId) {
        const storedMaterial = await EduSyncStorage.getMaterial(materialId);
        if (storedMaterial) {
            if (storedMaterial.userId && storedMaterial.userId !== 'guest' && String(storedMaterial.userId) !== String(reqUserId)) {
                const err = new Error('Forbidden access to uploaded study material');
                err.status = 403;
                throw err;
            }
            if (!resolvedText && storedMaterial.combinedText) resolvedText = storedMaterial.combinedText;
            if (!resolvedPlan && storedMaterial.studyPlan) resolvedPlan = storedMaterial.studyPlan;
            resolvedTopicHint = storedMaterial.primaryTopic || '';
        }
    }

    if (!resolvedText && typeof rawQuery === 'string' && rawQuery.trim().length > 220) {
        resolvedText = rawQuery.trim();
    }

    return {
        materialText: resolvedText,
        studyPlan: resolvedPlan,
        topicHint: resolvedTopicHint
    };
}

function buildSessionPayload(req, { sessionId, activeMode, pipelineResult, query, language, level, studyPlan, materialId, materialText }) {
    const modeState = {
        [activeMode]: activeMode === 'chatgpt'
            ? {
                answer: pipelineResult.answer,
                messages: pipelineResult.messages,
                citations: pipelineResult.citations,
                freePortals: pipelineResult.freePortals,
                lastDomainAnalysis: pipelineResult.domainAnalysis
            }
            : activeMode === 'live_teacher'
                ? {
                    curriculum: pipelineResult.curriculum,
                    citations: pipelineResult.citations,
                    freePortals: pipelineResult.freePortals,
                    currentStageIndex: 0
                }
                : {
                    conceptPrimer: pipelineResult.conceptPrimer,
                    questions: pipelineResult.questions,
                    citations: pipelineResult.citations,
                    freePortals: pipelineResult.freePortals
                }
    };

    return {
        id: sessionId,
        userId: req.userId,
        query: query || pipelineResult.topic,
        topic: pipelineResult.topic,
        selectedMode: activeMode,
        mode: activeMode,
        language,
        level: pipelineResult.domainAnalysis?.explanationLevel || level || 'intermediate',
        domainAnalysis: pipelineResult.domainAnalysis,
        domainProfile: pipelineResult.domainProfile,
        studyPlan: studyPlan || null,
        materialId: materialId || null,
        materialText: materialText ? materialText.slice(0, 4500) : '',
        modeState,
        // Populate curriculum ONLY when active mode is live_teacher
        curriculum: activeMode === 'live_teacher' ? pipelineResult.curriculum : undefined,
        currentStageIndex: 0,
        doubts: [],
        executionAudit: pipelineResult.executionAudit,
        createdAt: new Date().toISOString()
    };
}

function formatLearnResponse(session, pipelineResult, studentProfile, knowledgeRadar) {
    const activeMode = session.selectedMode;
    const base = {
        success: true,
        sessionId: session.id,
        mode: activeMode,
        selectedMode: activeMode,
        topic: session.topic,
        domainAnalysis: pipelineResult.domainAnalysis,
        domainProfile: pipelineResult.domainProfile,
        citations: pipelineResult.citations || [],
        freePortals: pipelineResult.freePortals || [],
        studyPlan: session.studyPlan,
        knowledgeRadar,
        executionAudit: pipelineResult.executionAudit,
        studentProfile: {
            weaknesses: studentProfile.weaknesses || [],
            topicsMastered: studentProfile.topicsMastered || [],
            preferredMethod: studentProfile.preferredMethod || 'visual'
        }
    };

    if (activeMode === 'chatgpt') {
        return {
            ...base,
            answer: pipelineResult.answer,
            messages: pipelineResult.messages
        };
    }
    if (activeMode === 'live_teacher') {
        return {
            ...base,
            curriculum: pipelineResult.curriculum
        };
    }
    return {
        ...base,
        conceptPrimer: pipelineResult.conceptPrimer,
        questions: pipelineResult.questions
    };
}

// -------------------------------------------------------------
// 1. POST /api/edusync/upload-material
// -------------------------------------------------------------
router.post('/upload-material', upload.array('files', 10), verifyUploadedFiles, async (req, res) => {
    try {
        const rawText = req.body.text || req.body.syllabus || req.body.notes || '';
        const language = req.body.language || 'en';
        const files = Array.isArray(req.files) ? req.files : [];

        if (!rawText.trim() && files.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'Please enter a topic/syllabus or attach at least one document, image, or audio file.'
            });
        }

        const extraction = await extractStudentMaterials({ rawText, files, language });

        await EduSyncStorage.saveMaterial(extraction.materialId, {
            ...extraction,
            userId: req.userId
        });

        await EduSyncStorage.saveProfile(req.userId, {
            studyPlan: extraction.studyPlan,
            recentUploadTopic: extraction.primaryTopic
        });

        return res.json({
            success: true,
            materialId: extraction.materialId,
            combinedText: extraction.combinedText,
            fileSummaries: extraction.fileSummaries,
            modalities: extraction.modalities,
            primaryTopic: extraction.primaryTopic,
            detectedTopics: extraction.detectedTopics,
            studyPlan: extraction.studyPlan,
            domainProfile: extraction.domainProfile
        });
    } catch (err) {
        console.error('[EduSync /upload-material] Error:', err);
        return res.status(500).json({ success: false, error: err.message });
    }
});

// -------------------------------------------------------------
// 2. POST /api/edusync/learn (Strictly Isolated Single-Mode Execution)
// -------------------------------------------------------------
router.post('/learn', llmRateLimiter, async (req, res) => {
    const abortController = new AbortController();
    req.on('close', () => {
        if (!res.writableEnded) abortController.abort();
    });

    try {
        const {
            query,
            topic,
            materialId,
            materialText: rawMaterialText,
            studyPlan: rawStudyPlan,
            mode = 'chatgpt',
            language = 'en',
            level = null,
            difficulty = 'medium',
            questionCount = 5
        } = req.body || {};

        const ctx = await resolveMaterialContext({
            materialId,
            materialText: rawMaterialText,
            rawQuery: query,
            studyPlan: rawStudyPlan,
            reqUserId: req.userId
        });

        const rawTopicInput = query || topic || ctx.topicHint;
        if (!rawTopicInput && !ctx.materialText) {
            return res.status(400).json({
                success: false,
                error: 'Please enter a question, topic, or upload study material.'
            });
        }

        const activeMode = normalizeMode(mode);
        const studentProfile = EduSyncStorage.getProfile(req.userId);

        const pipelineResult = await executeIsolatedModePipeline({
            mode: activeMode,
            query: rawTopicInput || 'Study uploaded material',
            level,
            difficulty,
            questionCount,
            language,
            materialText: ctx.materialText,
            signal: abortController.signal
        });

        const sessionId = 'sess_' + crypto.randomBytes(8).toString('hex');
        const sessionObj = buildSessionPayload(req, {
            sessionId,
            activeMode,
            pipelineResult,
            query: rawTopicInput,
            language,
            level,
            studyPlan: ctx.studyPlan,
            materialId,
            materialText: ctx.materialText
        });

        await EduSyncStorage.saveSession(sessionId, sessionObj);
        const knowledgeRadar = EduSyncKnowledgeGraph.assessPrerequisites(pipelineResult.topic, studentProfile);

        return res.json(formatLearnResponse(sessionObj, pipelineResult, studentProfile, knowledgeRadar));
    } catch (err) {
        if (err.name === 'AbortError' || abortController.signal.aborted) {
            return res.status(499).end();
        }
        console.error('[EduSync /learn] Error:', err);
        return res.status(err.status || 500).json({
            success: false,
            error: err.message || 'Could not process learning request'
        });
    }
});

// -------------------------------------------------------------
// 3. POST & GET /api/edusync/learn/stream (Real Token-by-Token SSE)
// -------------------------------------------------------------
async function handleLearnStream(req, res) {
    const abortController = new AbortController();
    req.on('close', () => abortController.abort());

    const src = req.method === 'POST' ? (req.body || {}) : (req.query || {});
    const {
        query = '',
        topic = '',
        materialId = '',
        materialText: rawMaterialText = '',
        studyPlan: rawStudyPlan = null,
        mode = 'chatgpt',
        language = 'en',
        level = null,
        difficulty = 'medium',
        questionCount = 5
    } = src;

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendEvent = (event, payload) => {
        if (res.writableEnded || abortController.signal.aborted) return;
        res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
    };

    try {
        const ctx = await resolveMaterialContext({
            materialId,
            materialText: rawMaterialText,
            rawQuery: query,
            studyPlan: rawStudyPlan,
            reqUserId: req.userId
        });

        const rawInput = query || topic || ctx.topicHint;
        if (!rawInput && !ctx.materialText) {
            sendEvent('error', { message: 'Please enter a question or topic.' });
            return res.end();
        }

        const activeMode = normalizeMode(mode);
        const sessionId = 'sess_' + crypto.randomBytes(8).toString('hex');
        const studentProfile = EduSyncStorage.getProfile(req.userId);

        const pipelineResult = await executeIsolatedModePipeline({
            mode: activeMode,
            query: rawInput,
            level,
            difficulty,
            questionCount,
            language,
            materialText: ctx.materialText,
            signal: abortController.signal,
            onMeta: (meta) => {
                sendEvent('meta', {
                    sessionId,
                    mode: activeMode,
                    ...meta
                });
            },
            onChunk: (delta) => {
                sendEvent('chunk', { delta });
            }
        });

        if (abortController.signal.aborted) return res.end();

        const sessionObj = buildSessionPayload(req, {
            sessionId,
            activeMode,
            pipelineResult,
            query: rawInput,
            language,
            level,
            studyPlan: ctx.studyPlan,
            materialId,
            materialText: ctx.materialText
        });
        await EduSyncStorage.saveSession(sessionId, sessionObj);
        const knowledgeRadar = EduSyncKnowledgeGraph.assessPrerequisites(pipelineResult.topic, studentProfile);

        sendEvent('done', formatLearnResponse(sessionObj, pipelineResult, studentProfile, knowledgeRadar));
        return res.end();
    } catch (err) {
        if (!abortController.signal.aborted) {
            console.error('[EduSync /learn/stream] Error:', err);
            sendEvent('error', { message: err.message || 'Streaming failed' });
        }
        return res.end();
    }
}

router.post('/learn/stream', llmRateLimiter, handleLearnStream);
router.get('/learn/stream', llmRateLimiter, handleLearnStream);

// -------------------------------------------------------------
// 4. POST /api/edusync/doubt & /doubt/stream (Mode-Scoped Context Aware)
// -------------------------------------------------------------
router.post('/doubt', llmRateLimiter, async (req, res) => {
    const abortController = new AbortController();
    req.on('close', () => {
        if (!res.writableEnded) abortController.abort();
    });

    try {
        const { sessionId, topic, stageIndex = 0, doubt, mode = null, interrupted = false } = req.body || {};
        if (!doubt || !String(doubt).trim()) {
            return res.status(400).json({ success: false, error: 'Please provide your question.' });
        }

        const session = sessionId ? EduSyncStorage.getSession(sessionId) : null;
        if (session && !canAccessSession(session, req)) {
            return res.status(403).json({ success: false, error: 'Unauthorized session access' });
        }

        const effectiveSession = session || {
            id: sessionId || null,
            userId: req.userId,
            topic: topic || 'Concept Study',
            selectedMode: normalizeMode(mode || 'chatgpt'),
            modeState: {}
        };

        const result = await executeModeScopedFollowUp({
            session: effectiveSession,
            question: doubt.trim(),
            mode,
            stageIndex: Number(stageIndex) || 0,
            interrupted: Boolean(interrupted),
            signal: abortController.signal
        });

        if (session) {
            const activeMode = result.mode;
            session.modeState = session.modeState || {};
            if (activeMode === 'chatgpt') {
                session.modeState.chatgpt = {
                    ...(session.modeState.chatgpt || {}),
                    messages: result.messages,
                    citations: result.citations,
                    freePortals: result.freePortals,
                    lastDomainAnalysis: result.domainAnalysis
                };
                session.domainAnalysis = result.domainAnalysis;
                session.topic = result.topic;
            }
            session.doubts = session.doubts || [];
            session.doubts.push({
                id: `doubt_${Date.now()}`,
                mode: activeMode,
                doubt: doubt.trim(),
                answer: result.answer,
                interrupted: Boolean(interrupted),
                timestamp: new Date().toISOString()
            });
            await EduSyncStorage.saveSession(session.id, session);
        }

        return res.json({
            success: true,
            resolution: result,
            ...result
        });
    } catch (err) {
        if (err.name === 'AbortError' || abortController.signal.aborted) return res.status(499).end();
        console.error('[EduSync /doubt] Error:', err);
        return res.status(err.status || 500).json({ success: false, error: err.message });
    }
});

router.post('/doubt/stream', llmRateLimiter, async (req, res) => {
    const abortController = new AbortController();
    req.on('close', () => abortController.abort());

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendEvent = (event, payload) => {
        if (res.writableEnded || abortController.signal.aborted) return;
        res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
    };

    try {
        const { sessionId, topic, stageIndex = 0, doubt, mode = null, interrupted = false } = req.body || {};
        if (!doubt || !String(doubt).trim()) {
            sendEvent('error', { message: 'Please provide your question.' });
            return res.end();
        }

        const session = sessionId ? EduSyncStorage.getSession(sessionId) : null;
        if (session && !canAccessSession(session, req)) {
            sendEvent('error', { message: 'Unauthorized session access' });
            return res.end();
        }

        const effectiveSession = session || {
            id: sessionId || null,
            userId: req.userId,
            topic: topic || 'Concept Study',
            selectedMode: normalizeMode(mode || 'chatgpt'),
            modeState: {}
        };

        const result = await executeModeScopedFollowUp({
            session: effectiveSession,
            question: doubt.trim(),
            mode,
            stageIndex: Number(stageIndex) || 0,
            interrupted: Boolean(interrupted),
            signal: abortController.signal,
            onMeta: (meta) => sendEvent('meta', meta),
            onChunk: (delta) => sendEvent('chunk', { delta })
        });

        if (abortController.signal.aborted) return res.end();

        if (session && result.mode === 'chatgpt') {
            session.modeState = session.modeState || {};
            session.modeState.chatgpt = {
                ...(session.modeState.chatgpt || {}),
                messages: result.messages,
                citations: result.citations,
                freePortals: result.freePortals,
                lastDomainAnalysis: result.domainAnalysis
            };
            session.domainAnalysis = result.domainAnalysis;
            session.topic = result.topic;
            await EduSyncStorage.saveSession(session.id, session);
        }

        sendEvent('done', { success: true, ...result });
        return res.end();
    } catch (err) {
        if (!abortController.signal.aborted) {
            console.error('[EduSync /doubt/stream] Error:', err);
            sendEvent('error', { message: err.message || 'Stream interrupted' });
        }
        return res.end();
    }
});

// -------------------------------------------------------------
// 5. POST /api/edusync/mode/switch (Explicit User Mode Switch Only)
// Runs ONLY the newly requested mode pipeline using existing context
// -------------------------------------------------------------
router.post('/mode/switch', llmRateLimiter, async (req, res) => {
    try {
        const { sessionId, targetMode, questionCount = 5, difficulty = 'medium' } = req.body || {};
        if (!sessionId || !targetMode) {
            return res.status(400).json({ success: false, error: 'sessionId and targetMode are required' });
        }
        const session = EduSyncStorage.getSession(sessionId);
        if (!session) {
            return res.status(404).json({ success: false, error: 'Session not found' });
        }
        if (!canAccessSession(session, req)) {
            return res.status(403).json({ success: false, error: 'Unauthorized session access' });
        }

        const nextMode = normalizeMode(targetMode);
        session.selectedMode = nextMode;
        session.mode = nextMode;
        session.modeState = session.modeState || {};

        // If already computed in this session earlier, return stored isolated state immediately (0 LLM calls!)
        if (session.modeState[nextMode]) {
            await EduSyncStorage.saveSession(session.id, session);
            const studentProfile = EduSyncStorage.getProfile(req.userId);
            const knowledgeRadar = EduSyncKnowledgeGraph.assessPrerequisites(session.topic, studentProfile);
            return res.json(formatLearnResponse(
                session,
                {
                    ...session.modeState[nextMode],
                    topic: session.topic,
                    domainAnalysis: session.domainAnalysis,
                    domainProfile: session.domainProfile,
                    executionAudit: { executedMode: nextMode, skippedModes: ['chatgpt', 'live_teacher', 'practice'].filter(m => m !== nextMode), llmCalls: 0, cached: true }
                },
                studentProfile,
                knowledgeRadar
            ));
        }

        // Execute ONLY the newly chosen mode's isolated pipeline
        const pipelineResult = await executeIsolatedModePipeline({
            mode: nextMode,
            query: session.query || session.topic,
            session,
            level: session.level,
            difficulty,
            questionCount,
            language: session.language || 'en',
            materialText: session.materialText || ''
        });

        const freshPayload = buildSessionPayload(req, {
            sessionId: session.id,
            activeMode: nextMode,
            pipelineResult,
            query: session.query,
            language: session.language,
            level: session.level,
            studyPlan: session.studyPlan,
            materialId: session.materialId,
            materialText: session.materialText
        });

        session.modeState[nextMode] = freshPayload.modeState[nextMode];
        if (nextMode === 'live_teacher') session.curriculum = pipelineResult.curriculum;
        session.executionAudit = pipelineResult.executionAudit;
        await EduSyncStorage.saveSession(session.id, session);

        const studentProfile = EduSyncStorage.getProfile(req.userId);
        const knowledgeRadar = EduSyncKnowledgeGraph.assessPrerequisites(session.topic, studentProfile);

        return res.json(formatLearnResponse(session, pipelineResult, studentProfile, knowledgeRadar));
    } catch (err) {
        return res.status(err.status || 500).json({ success: false, error: err.message });
    }
});

// -------------------------------------------------------------
// 6. SESSION & JOB ENDPOINTS
// -------------------------------------------------------------
router.post('/curriculum/generate', llmRateLimiter, async (req, res) => {
    try {
        const { topic, language = 'en', level = 'intermediate', questionCount = 5, materialId, mode = 'live_teacher' } = req.body || {};
        if (!topic && !materialId) {
            return res.status(400).json({ success: false, error: 'topic or materialId is required' });
        }
        const ctx = await resolveMaterialContext({ materialId, materialText: req.body.materialText, reqUserId: req.userId });
        const job = await defaultQueue.addJob('CURRICULUM_GENERATION', {
            topic: topic || ctx.topicHint || 'Study Concept',
            mode: normalizeMode(mode),
            language,
            level,
            questionCount,
            materialText: ctx.materialText,
            studyPlan: ctx.studyPlan
        });
        return res.status(202).json({
            success: true,
            jobId: job.id,
            statusUrl: `/api/jobs/${job.id}`,
            streamUrl: `/api/jobs/${job.id}/stream`
        });
    } catch (err) {
        return res.status(err.status || 500).json({ success: false, error: err.message });
    }
});

router.get('/session/:id', async (req, res) => {
    try {
        const session = EduSyncStorage.getSession(req.params.id);
        if (!session) return res.status(404).json({ success: false, error: 'Session not found' });
        if (!canAccessSession(session, req)) {
            return res.status(403).json({ success: false, error: 'Unauthorized session access' });
        }

        const profile = EduSyncStorage.getProfile(req.userId);
        const knowledgeRadar = EduSyncKnowledgeGraph.assessPrerequisites(session.topic, profile);
        return res.json({
            success: true,
            session,
            knowledgeRadar,
            domainAnalysis: session.domainAnalysis || null,
            domainProfile: session.domainProfile || classifyDomainProfile(session.topic, session.materialText || ''),
            studyPlan: session.studyPlan || buildStructuredStudyPlan({ primaryTopic: session.topic }),
            studentProfile: {
                weaknesses: profile.weaknesses || [],
                topicsMastered: profile.topicsMastered || [],
                preferredMethod: profile.preferredMethod || 'visual'
            }
        });
    } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});

router.post('/session/:id/progress', async (req, res) => {
    try {
        const { stageIndex = 0, score = null, completed = false } = req.body || {};
        const session = EduSyncStorage.getSession(req.params.id);
        if (!session) return res.status(404).json({ success: false, error: 'Session not found' });
        if (!canAccessSession(session, req)) {
            return res.status(403).json({ success: false, error: 'Unauthorized session access' });
        }

        const updated = await EduSyncStorage.updateSessionStage(req.params.id, stageIndex, {
            lastScore: score !== null ? Number(score) : session.lastScore,
            completed: Boolean(completed)
        });

        const totalStages = session.curriculum?.stages?.length || session.modeState?.live_teacher?.curriculum?.stages?.length || 5;
        const isDone = Boolean(completed) || Number(stageIndex) >= totalStages - 1;
        let sm2Schedule = null;

        if (isDone) {
            const numericScore = score !== null ? Number(score) : 90;
            await EduSyncStorage.recordSessionCompletion(req.userId, session.topic, numericScore);
            const quality = Math.max(1, Math.min(5, Math.round((numericScore / 100) * 5)));
            sm2Schedule = SpacedRepetitionEngine.recordReviewCompletion(req.userId, session.topic, quality);
        }

        return res.json({ success: true, session: updated, completed: isDone, sm2Schedule });
    } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});

router.get('/recent-sessions', async (req, res) => {
    try {
        const limit = Number(req.query.limit) || 15;
        const sessions = EduSyncStorage.listRecentSessions(req.userId, limit);
        return res.json({ success: true, sessions });
    } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});

router.post('/re-explain', llmRateLimiter, async (req, res) => {
    try {
        const { sessionId, topic, stageIndex = 0, stage = null, method = 'simple', language = 'en' } = req.body || {};
        const session = sessionId ? EduSyncStorage.getSession(sessionId) : null;
        if (session && !canAccessSession(session, req)) {
            return res.status(403).json({ success: false, error: 'Unauthorized session access' });
        }
        const stageObj = stage || session?.curriculum?.stages?.[Number(stageIndex) || 0] || { title: topic || 'Concept' };
        const studentProfile = EduSyncStorage.getProfile(req.userId);

        const reExplanation = await EduSyncEngine.reExplainStage({
            topic: topic || session?.topic || 'Study Concept',
            stage: stageObj,
            method,
            language: language || session?.language || 'en',
            studentProfile
        });

        return res.json({ success: true, reExplanation });
    } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});

router.post('/diagnose-misconception', llmRateLimiter, async (req, res) => {
    try {
        const { topic, questionObj, selectedIndex, correctIndex } = req.body || {};
        if (!topic || !questionObj) {
            return res.status(400).json({ success: false, error: 'topic and questionObj are required' });
        }

        const diagnosis = await EduSyncEngine.diagnoseMisconception(
            topic,
            questionObj,
            Number(selectedIndex),
            Number(correctIndex),
            req.userId
        );

        try {
            StudentIntelligenceEngine.recordLearningEvent({
                studentId: req.userId,
                studentName: req.user?.name || 'Student Learner',
                eventType: 'PRACTICE_ANSWER',
                concept: topic,
                isCorrect: Number(selectedIndex) === Number(correctIndex),
                score: Number(selectedIndex) === Number(correctIndex) ? 100 : 0,
                misconception: diagnosis.misconception,
                source: 'edusync_practice'
            });
        } catch (_) {}

        return res.json({ success: true, diagnosis });
    } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});

// -------------------------------------------------------------
// 7. CONCEPT RADAR, PROFILE, PREFERENCES & STUDY PLAN
// -------------------------------------------------------------
router.get('/concept-radar/:topic', async (req, res) => {
    try {
        const topic = decodeURIComponent(req.params.topic || '');
        const profile = EduSyncStorage.getProfile(req.userId);
        const radar = EduSyncKnowledgeGraph.assessPrerequisites(topic, profile);
        const details = EduSyncKnowledgeGraph.getConceptDetails(topic);
        return res.json({
            success: true,
            radar,
            details,
            domainProfile: classifyDomainProfile(topic)
        });
    } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});

router.get('/profile', async (req, res) => {
    try {
        const profile = EduSyncStorage.getProfile(req.userId);
        const recentSessions = EduSyncStorage.listRecentSessions(req.userId, 12);
        const dailyRevisionQueue = SpacedRepetitionEngine.getDailyReviewQueue(req.userId, 5);
        const recentTopic = profile.recentUploadTopic || recentSessions[0]?.topic || 'Foundations';

        const studyPlan = profile.studyPlan || buildStructuredStudyPlan({ primaryTopic: recentTopic });
        const planItems = (studyPlan?.units || []).slice(0, 3).map((u, idx) => ({
            step: idx + 1,
            action: idx === 0 ? 'Learn Now' : idx === 1 ? 'Explore Deeply' : 'Check Mastery',
            topic: u.title || recentTopic,
            goal: u.summary || `Master ${u.title || recentTopic} step by step`,
            method: idx === 2 ? 'practice' : 'chatgpt'
        }));

        if (planItems.length === 0) {
            planItems.push({
                step: 1,
                action: 'Learn Concept',
                topic: recentTopic,
                goal: `Build a solid foundation in ${recentTopic}`,
                method: 'chatgpt'
            });
        }

        return res.json({
            success: true,
            profile,
            recentSessions,
            studyPlan,
            recommendations: { studyPlan: planItems },
            dailyRevisionQueue,
            allConcepts: EduSyncKnowledgeGraph.getAllConcepts()
        });
    } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});

router.post('/profile/preference', async (req, res) => {
    try {
        const { preferredMethod } = req.body || {};
        const validMethods = ['visual', 'analogy', 'code', 'simple', 'examples', 'diagrams', 'notes'];
        if (!preferredMethod || !validMethods.includes(preferredMethod)) {
            return res.status(400).json({
                success: false,
                error: `preferredMethod must be one of: ${validMethods.join(', ')}`
            });
        }

        const updated = await EduSyncStorage.saveProfile(req.userId, { preferredMethod });
        return res.json({ success: true, profile: updated });
    } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});

// -------------------------------------------------------------
// 8. CONNECTED QUIZZES, SPACED REPETITION & TEACHER ANALYTICS
// -------------------------------------------------------------
router.get('/connected-quizzes', async (req, res) => {
    try {
        const topic = String(req.query.topic || '').trim().toLowerCase();
        const dbUp = await isDatabaseAvailable();
        if (!dbUp) return res.json({ success: true, quizzes: [] });

        const allQuizzes = await prisma.quiz.findMany({
            take: 30,
            orderBy: { createdAt: 'desc' },
            select: { id: true, title: true, code: true, createdAt: true, questions: true }
        });

        const matching = allQuizzes
            .filter(q => !topic || q.title?.toLowerCase().includes(topic))
            .slice(0, 6)
            .map(q => ({
                id: q.id,
                title: q.title,
                code: q.code,
                questionCount: Array.isArray(q.questions) ? q.questions.length : 0,
                createdAt: q.createdAt
            }));

        return res.json({ success: true, quizzes: matching });
    } catch (_) {
        return res.json({ success: true, quizzes: [] });
    }
});

router.post('/teacher-coach', llmRateLimiter, async (req, res) => {
    try {
        const { topic = null } = req.body || {};
        const result = await EduSyncEngine.generateTeacherCoaching({ teacherId: req.userId, topic });
        return res.json(result);
    } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});

router.get('/class-telemetry', async (_req, res) => {
    try {
        const analytics = StudentIntelligenceEngine.getClassAnalyticsSummary();
        return res.json({ success: true, analytics });
    } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});

router.get('/daily-revision', async (req, res) => {
    try {
        const limit = Number(req.query.limit) || 10;
        const queue = SpacedRepetitionEngine.getDailyReviewQueue(req.userId, limit);
        return res.json({ success: true, queue });
    } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});

router.post('/daily-revision/complete', async (req, res) => {
    try {
        const { conceptId, topic, quality = 5 } = req.body || {};
        const targetConcept = conceptId || topic;
        if (!targetConcept) {
            return res.status(400).json({ success: false, error: 'conceptId or topic is required' });
        }
        const schedule = SpacedRepetitionEngine.recordReviewCompletion(req.userId, targetConcept, Number(quality));
        return res.json({ success: true, schedule });
    } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});

module.exports = router;
