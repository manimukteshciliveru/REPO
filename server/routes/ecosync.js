/**
 * server/routes/ecosync.js
 * 
 * Core EduSync / EcoSync REST API Routes.
 * Mount points:
 *   /api/edusync
 *   /api/ecosync
 */

'use strict';

const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const crypto = require('crypto');

const EcoSyncStorage = require('../services/ecosyncStorage');
const EcoSyncKnowledgeGraph = require('../services/ecosyncKnowledgeGraph');
const EcoSyncEngine = require('../services/ecosyncEngine');
const { defaultQueue } = require('../services/queue/jobQueue');

// In-flight request deduplication map to prevent thundering-herd duplicate LLM synthesis
const inFlightCurriculumPromises = new Map();

async function getOrFetchCurriculumDeduplicated(topic, studentProfile, intent, options) {
    const { language = 'en', level = 'intermediate', mode = 'live_teacher' } = options;
    const dedupKey = `${topic}_${language}_${level}_${mode}`.toLowerCase();

    if (inFlightCurriculumPromises.has(dedupKey)) {
        return await inFlightCurriculumPromises.get(dedupKey);
    }

    const promise = EcoSyncEngine.generateCurriculum(topic, studentProfile, intent, options)
        .finally(() => {
            inFlightCurriculumPromises.delete(dedupKey);
        });

    inFlightCurriculumPromises.set(dedupKey, promise);
    return await promise;
}

// Background worker for curriculum generation jobs
defaultQueue.registerWorker('CURRICULUM_GENERATION', async (job, { setProgress, complete }) => {
    setProgress('INDEXING', 25);
    setProgress('CHUNKING', 50);
    setProgress('GENERATING', 75);
    const curriculum = await EcoSyncKnowledgeGraph.getCurriculumForTopic(job.payload.topic || 'Computer Science');
    complete({
        curriculum,
        unitsCount: job.payload.unitsCount || 4,
        resultUrl: `/api/ecosync/curriculum/${encodeURIComponent(job.payload.topic || 'CS')}`
    });
});

// -------------------------------------------------------------
// Optional Auth Middleware
// Supports JWT via cookie, x-auth-token, or Authorization: Bearer
// Falls back gracefully to a consistent guest session
// -------------------------------------------------------------
function optionalAuth(req, res, next) {
    try {
        const token = req.cookies?.token || 
                      req.header('x-auth-token') || 
                      req.header('authorization')?.replace(/^Bearer\s+/i, '');

        if (token && process.env.JWT_SECRET) {
            try {
                const decoded = jwt.verify(token, process.env.JWT_SECRET);
                req.user = decoded.user || decoded;
                req.userId = String(req.user.id || req.user._id || 'guest');
                return next();
            } catch (_) {}
        }
    } catch (_) {}

    // Fallback: Cryptographically signed random anonymous guest identity (not IP hash)
    let guestId = null;
    const guestSecret = process.env.JWT_SECRET || 'ecosync_guest_signature_secret';
    const existingGuestToken = req.cookies?.guest_token;

    if (existingGuestToken) {
        try {
            const decodedGuest = jwt.verify(existingGuestToken, guestSecret);
            if (decodedGuest?.guestId) {
                guestId = decodedGuest.guestId;
            }
        } catch (_) {}
    }

    if (!guestId) {
        guestId = `guest_${crypto.randomUUID()}`;
        try {
            const signedGuest = jwt.sign({ guestId, role: 'guest' }, guestSecret, { expiresIn: '90d' });
            res.cookie('guest_token', signedGuest, {
                httpOnly: true,
                sameSite: 'lax',
                maxAge: 90 * 24 * 60 * 60 * 1000
            });
        } catch (_) {}
    }

    req.user = {
        id: guestId,
        role: 'guest',
        name: 'Guest Learner'
    };
    req.userId = guestId;
    next();
}

router.use(optionalAuth);

// -------------------------------------------------------------
// 1. UNIFIED EDUCATIONAL ENTRYPOINT
// POST /api/edusync/learn
// -------------------------------------------------------------
router.post('/learn', async (req, res) => {
    try {
        const {
            query,
            mode = 'live_teacher', // 'content' | 'live_teacher' | 'practice'
            teachMode = false,
            practiceMode = false,
            language = 'en',
            level = 'intermediate',
            difficulty = 'Medium',
            questionCount = 5
        } = req.body;
        if (!query || typeof query !== 'string' || !query.trim()) {
            return res.status(400).json({ success: false, error: 'Query string is required.' });
        }

        const userId = req.userId;
        const studentProfile = EcoSyncStorage.getProfile(userId);

        // 1. Extract canonical topic
        const topic = EcoSyncEngine.extractTopicFromQuery(query);

        // 2. Detect student intent
        const intent = EcoSyncEngine.detectStudentIntent(query, teachMode, practiceMode, mode);

        // 3. Assess prerequisite readiness
        const prereqAssessment = EcoSyncKnowledgeGraph.assessPrerequisites(topic, studentProfile);

        // 4. Generate/fetch full 10-stage universal curriculum (with thundering-herd deduplication)
        const { curriculum, source } = await getOrFetchCurriculumDeduplicated(topic, studentProfile, intent, { language, level, mode });

        // 5. Create active session
        const sessionId = `session_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
        const newSession = {
            id: sessionId,
            userId,
            query,
            topic,
            intent,
            source,
            prerequisites: prereqAssessment,
            curriculum,
            mode,
            language,
            level,
            difficulty,
            currentStageIndex: 0,
            stageProgress: {},
            doubts: [],
            reExplanations: [],
            createdAt: new Date().toISOString()
        };

        EcoSyncStorage.saveSession(sessionId, newSession);

        // Response tailored to intent
        return res.json({
            success: true,
            sessionId,
            topic,
            intent,
            session: newSession,
            prerequisites: prereqAssessment,
            curriculum
        });
    } catch (err) {
        console.error('[ecosync] Error in /learn endpoint:', err);
        return res.status(500).json({ success: false, error: 'Internal educational pipeline error', details: err.message });
    }
});

// -------------------------------------------------------------
// 1B. PROGRESSIVE STREAMING EDUCATIONAL ENTRYPOINT (SSE)
// GET /api/edusync/learn/stream?query=...&mode=...&level=...
// -------------------------------------------------------------
router.get('/learn/stream', async (req, res) => {
    try {
        const query = req.query.query;
        const mode = req.query.mode || 'live_teacher';
        const language = req.query.language || 'en';
        const level = req.query.level || 'intermediate';

        if (!query || typeof query !== 'string' || !query.trim()) {
            return res.status(400).json({ success: false, error: 'Query string is required.' });
        }

        // Set SSE Headers
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        if (typeof res.flushHeaders === 'function') res.flushHeaders();

        // 15-second keep-alive heartbeat for corporate proxies and cloud load balancers
        const keepAliveTimer = setInterval(() => {
            if (!res.writableEnded) {
                res.write(': keep-alive\n\n');
            } else {
                clearInterval(keepAliveTimer);
            }
        }, 15000);

        req.on('close', () => clearInterval(keepAliveTimer));

        const sendEvent = (event, data) => {
            res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
        };

        const userId = req.userId;
        const studentProfile = EcoSyncStorage.getProfile(userId);
        const topic = EcoSyncEngine.extractTopicFromQuery(query);
        const intent = EcoSyncEngine.detectStudentIntent(query, mode !== 'practice', mode === 'practice', mode);
        const prereqAssessment = EcoSyncKnowledgeGraph.assessPrerequisites(topic, studentProfile);

        const sessionId = `session_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

        // Immediately emit INIT event
        sendEvent('init', {
            sessionId,
            topic,
            intent,
            prerequisites: prereqAssessment,
            mode
        });

        // Generate curriculum (with fast LRU cache & thundering-herd deduplication)
        const { curriculum, source } = await getOrFetchCurriculumDeduplicated(topic, studentProfile, intent, { language, level, mode });

        const newSession = {
            id: sessionId,
            userId,
            query,
            topic,
            intent,
            source,
            prerequisites: prereqAssessment,
            curriculum,
            mode,
            language,
            level,
            currentStageIndex: 0,
            stageProgress: {},
            doubts: [],
            reExplanations: [],
            createdAt: new Date().toISOString()
        };
        EcoSyncStorage.saveSession(sessionId, newSession);

        // Stream individual stages
        if (Array.isArray(curriculum?.stages)) {
            for (let i = 0; i < curriculum.stages.length; i++) {
                sendEvent('stage', {
                    stageIndex: i,
                    stage: curriculum.stages[i],
                    totalStages: curriculum.stages.length
                });
            }
        }

        sendEvent('complete', {
            sessionId,
            session: newSession,
            curriculum
        });

        clearInterval(keepAliveTimer);
        res.write('event: done\ndata: {}\n\n');
        res.end();
    } catch (err) {
        clearInterval(keepAliveTimer);
        console.error('[ecosync] Error in /learn/stream:', err);
        res.write(`event: error\ndata: ${JSON.stringify({ error: err.message })}\n\n`);
        res.end();
    }
});

// -------------------------------------------------------------
// 2. MISCONCEPTION FORENSICS & RE-TEACHING
// POST /api/edusync/diagnose-misconception
// -------------------------------------------------------------
router.post('/diagnose-misconception', async (req, res) => {
    try {
        const { topic, question, selectedIndex, correctIndex, sessionId } = req.body;
        if (!topic || question === undefined || selectedIndex === undefined) {
            return res.status(400).json({ success: false, error: 'Missing required parameters.' });
        }

        const diagnosis = await EcoSyncEngine.diagnoseMisconception(
            topic,
            question,
            selectedIndex,
            correctIndex,
            req.userId
        );

        return res.json({
            success: true,
            diagnosis
        });
    } catch (err) {
        console.error('[ecosync] Error in /diagnose-misconception:', err);
        return res.status(500).json({ success: false, error: 'Diagnostic forensics failed', details: err.message });
    }
});

// -------------------------------------------------------------
// 3. LIVE DOUBT RESOLUTION
// POST /api/edusync/doubt
// -------------------------------------------------------------
router.post('/doubt', async (req, res) => {
    try {
        const { sessionId, doubt, currentStageIndex = 0, mode = 'live_teacher' } = req.body;
        if (!sessionId || !doubt) {
            return res.status(400).json({ success: false, error: 'Session ID and doubt text are required.' });
        }

        const session = EcoSyncStorage.getSession(sessionId);
        if (!session) {
            return res.status(404).json({ success: false, error: 'Session not found.' });
        }

        const studentProfile = EcoSyncStorage.getProfile(session.userId || req.userId);
        const resolution = await EcoSyncEngine.resolveLiveDoubt(session, doubt, currentStageIndex, studentProfile, { mode });

        return res.json({
            success: true,
            resolution
        });
    } catch (err) {
        console.error('[ecosync] Error in /doubt:', err);
        return res.status(500).json({ success: false, error: 'Failed to resolve live doubt', details: err.message });
    }
});

// -------------------------------------------------------------
// 4. GET SESSION DETAILS
// GET /api/edusync/session/:id
// -------------------------------------------------------------
router.get('/session/:id', (req, res) => {
    try {
        const session = EcoSyncStorage.getSession(req.params.id);
        if (!session) {
            return res.status(404).json({ success: false, error: 'Session not found.' });
        }
        return res.json({ success: true, session });
    } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});

// -------------------------------------------------------------
// 5. UPDATE SESSION STAGE & PROGRESS
// POST /api/edusync/session/:id/progress
// -------------------------------------------------------------
router.post('/session/:id/progress', (req, res) => {
    try {
        const { stageIndex, completed = true, timeSpentSeconds = 0, score = null } = req.body;
        const session = EcoSyncStorage.updateSessionStage(req.params.id, stageIndex, {
            completed,
            timeSpentSeconds,
            score
        });

        if (!session) {
            return res.status(404).json({ success: false, error: 'Session not found.' });
        }

        // If stage is summary or last stage, record mastery
        const totalStages = session.curriculum?.stages?.length || 10;
        if (stageIndex >= totalStages - 1) {
            EcoSyncStorage.recordSessionCompletion(req.userId, session.topic, score);
        }

        return res.json({ success: true, session });
    } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});

// -------------------------------------------------------------
// 6. GET STUDENT PROFILE & COGNITIVE MEMORY
// GET /api/edusync/profile
// -------------------------------------------------------------
router.get('/profile', (req, res) => {
    try {
        const profile = EcoSyncStorage.getProfile(req.userId);
        return res.json({ success: true, profile });
    } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});

// -------------------------------------------------------------
// 7. UPDATE STUDENT TEACHING STYLE PREFERENCE
// POST /api/edusync/profile/preference
// -------------------------------------------------------------
router.post('/profile/preference', (req, res) => {
    try {
        const { preferredMethod } = req.body;
        const valid = ['visual', 'analogy', 'simple', 'code'];
        if (!valid.includes(preferredMethod)) {
            return res.status(400).json({ success: false, error: `Invalid method. Must be one of: ${valid.join(', ')}` });
        }

        const profile = EcoSyncStorage.saveProfile(req.userId, { preferredMethod });
        return res.json({ success: true, profile });
    } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});

// -------------------------------------------------------------
// 8. CONCEPT RADAR TOPIC LOOKUP
// GET /api/edusync/concept-radar/:topic
// -------------------------------------------------------------
router.get('/concept-radar/:topic', (req, res) => {
    try {
        const profile = EcoSyncStorage.getProfile(req.userId);
        const radar = EcoSyncKnowledgeGraph.assessPrerequisites(req.params.topic, profile);
        return res.json({ success: true, radar });
    } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});

// -------------------------------------------------------------
// 9. LIST RECENT SESSIONS
// GET /api/edusync/recent-sessions
// -------------------------------------------------------------
router.get('/recent-sessions', (req, res) => {
    try {
        const limit = parseInt(req.query.limit, 10) || 10;
        const sessions = EcoSyncStorage.listRecentSessions(req.userId, limit);
        return res.json({ success: true, sessions });
    } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});


// -------------------------------------------------------------
// 10. CONNECTED QUIZZES & ASSIGNMENTS FOR A TOPIC

// -------------------------------------------------------------
// POST /api/edusync/re-explain
// Multi-Method Adaptive Re-Explanation (Simple / Analogy / Visual / Example / Same)
// -------------------------------------------------------------
router.post('/re-explain', async (req, res) => {
    try {
        const { sessionId, stageIndex = 0, stageId, topic, method = 'simple', language = 'en' } = req.body;
        if (!topic && !sessionId) {
            return res.status(400).json({ success: false, error: 'Topic or sessionId is required.' });
        }

        let activeSession = null;
        let stageObj = null;

        if (sessionId) {
            activeSession = EcoSyncStorage.getSession(sessionId);
            if (activeSession) {
                stageObj = activeSession.curriculum?.stages?.[stageIndex] || null;
            }
        }

        const effectiveTopic = topic || activeSession?.topic || 'Concept';
        const effectiveStage = stageObj || { title: stageId || 'Current Concept', voiceNarration: '' };
        const studentProfile = activeSession ? EcoSyncStorage.getProfile(activeSession.userId) : {};

        const reExplanation = await EcoSyncEngine.reExplainStage({
            topic: effectiveTopic,
            stage: effectiveStage,
            method,
            language: language || activeSession?.language || 'en',
            studentProfile
        });

        // Record re-explanation in session if active
        if (activeSession) {
            if (!activeSession.reExplanations) activeSession.reExplanations = [];
            activeSession.reExplanations.push({
                stageIndex,
                stageId: effectiveStage.id || stageId,
                method,
                reExplanation,
                timestamp: new Date().toISOString()
            });
            EcoSyncStorage.saveSession(sessionId, activeSession);
        }

        return res.json({ success: true, reExplanation });
    } catch (err) {
        console.error('[ecosync] /re-explain error:', err);
        return res.status(500).json({ success: false, error: 'Failed to re-explain stage', details: err.message });
    }
});

// GET /api/edusync/connected-quizzes
// -------------------------------------------------------------
router.get('/connected-quizzes', async (req, res) => {
    try {
        const topic = (req.query.topic || '').trim();
        const prisma = require('../lib/prisma');

        let quizzes = [];
        if (topic) {
            quizzes = await prisma.quiz.findMany({
                where: {
                    isActive: true,
                    isTemplate: false,
                    OR: [
                        { title: { contains: topic, mode: 'insensitive' } },
                        { description: { contains: topic, mode: 'insensitive' } }
                    ]
                },
                select: {
                    id: true,
                    title: true,
                    description: true,
                    joinCode: true,
                    difficulty: true,
                    timerPerQuestion: true,
                    questions: true,
                    createdAt: true
                },
                take: 6,
                orderBy: { createdAt: 'desc' }
            });
        }

        // If none found by strict topic, get general active quizzes
        if (quizzes.length === 0) {
            quizzes = await prisma.quiz.findMany({
                where: { isActive: true, isTemplate: false },
                select: {
                    id: true,
                    title: true,
                    description: true,
                    joinCode: true,
                    difficulty: true,
                    timerPerQuestion: true,
                    questions: true,
                    createdAt: true
                },
                take: 4,
                orderBy: { createdAt: 'desc' }
            });
        }

        const formatted = quizzes.map(q => ({
            id: q.id,
            title: q.title,
            description: q.description,
            joinCode: q.joinCode,
            difficulty: q.difficulty,
            timerPerQuestion: q.timerPerQuestion,
            questionCount: Array.isArray(q.questions) ? q.questions.length : 5,
            createdAt: q.createdAt
        }));

        return res.json({ success: true, quizzes: formatted });
    } catch (err) {
        console.error('[ecosync] /connected-quizzes error:', err);
        console.warn('[ecosync] /connected-quizzes db unavailable, returning empty list:', err.message);
        return res.json({ success: true, quizzes: [] });
    }
});

// -------------------------------------------------------------
// 9. STUDENT COGNITIVE PROFILE & ADAPTIVE STUDY PLAN
// GET /api/edusync/profile
// -------------------------------------------------------------
router.get('/profile', async (req, res) => {
    try {
        const userId = req.userId || 'guest';
        const profile = EcoSyncStorage.getProfile(userId);
        const recentSessions = EcoSyncStorage.listRecentSessions(userId, 6);

        // Derive strengths & weaknesses
        const mastered = profile.topicsMastered || [];
        const weaknesses = profile.weaknesses || [];
        const misconceptions = profile.misconceptions || [];

        // Synthesize dynamic personalized recommendations
        const whatToRevise = weaknesses.length > 0
            ? weaknesses.slice(0, 3)
            : ['Fundamentals of Data Structures', 'Time Complexity Analysis'];

        const whatToPractice = weaknesses.length > 0
            ? weaknesses.map(w => `${w} Diagnostic MCQ Drill`)
            : ['Array & Pointer Manipulation', 'Recursion & Call Stack Tracing'];

        const whatToLearnNext = mastered.length > 0
            ? mastered.map(m => `Advanced ${m} & System Design Applications`)
            : ['Linked Lists & Dynamic Memory', 'Binary Search & Divide-and-Conquer', 'Tree Traversals'];

        // Build personalized study plan
        const studyPlan = [
            {
                step: 1,
                action: 'Immediate Revision',
                topic: whatToRevise[0] || 'Core Memory Concepts',
                goal: 'Eliminate active cognitive misconceptions and address recorded traps',
                method: profile.preferredMethod || 'visual'
            },
            {
                step: 2,
                action: 'Diagnostic Practice',
                topic: whatToPractice[0] || 'Interactive MCQ Arena',
                goal: 'Reinforce mental models and verify invariant understanding',
                method: 'practice'
            },
            {
                step: 3,
                action: 'Next Milestone',
                topic: whatToLearnNext[0] || 'Graph Algorithms & BFS/DFS',
                goal: 'Expand knowledge graph frontier into downstream concepts',
                method: 'live_teacher'
            }
        ];

        return res.json({
            success: true,
            profile: {
                userId,
                preferredMethod: profile.preferredMethod || 'visual',
                totalSessionsCompleted: profile.totalSessionsCompleted || 0,
                topicsMastered: mastered,
                weaknesses,
                repeatedMistakes: profile.repeatedMistakes || {},
                misconceptions
            },
            recommendations: {
                whatToRevise,
                whatToPractice,
                whatToLearnNext,
                recommendedMethod: profile.preferredMethod || 'visual',
                studyPlan
            },
            recentSessions
        });
    } catch (err) {
        console.error('[ecosync] /profile error:', err);
        return res.status(500).json({ success: false, error: 'Failed to retrieve student profile' });
    }
});

// -------------------------------------------------------------
// POST /api/edusync/profile/preference
// -------------------------------------------------------------
router.post('/profile/preference', async (req, res) => {
    try {
        const userId = req.userId || 'guest';
        const { preferredMethod } = req.body;
        if (!preferredMethod) {
            return res.status(400).json({ success: false, error: 'preferredMethod required' });
        }

        const updated = EcoSyncStorage.saveProfile(userId, { preferredMethod });
        return res.json({ success: true, profile: updated });
    } catch (err) {
        console.error('[ecosync] /profile/preference error:', err);
        return res.status(500).json({ success: false, error: 'Failed to update preferences' });
    }
});

// -------------------------------------------------------------
// POST /api/edusync/curriculum/generate (Async Job for >3 Units)
// -------------------------------------------------------------
router.post('/curriculum/generate', async (req, res) => {
    try {
        const { topic = 'Data Structures', units = [], requestedUnits = 4 } = req.body;
        const totalUnits = (units && units.length > 0) ? units.length : Number(requestedUnits);

        if (totalUnits > 3) {
            const jobHandle = await defaultQueue.addJob('CURRICULUM_GENERATION', {
                topic,
                unitsCount: totalUnits
            });

            return res.status(202).json({
                success: true,
                status: 'QUEUED',
                jobId: jobHandle.jobId,
                pollUrl: jobHandle.pollUrl,
                streamUrl: jobHandle.streamUrl
            });
        }

        // Direct sync generation for small 1-3 unit requests
        const curriculum = await EcoSyncKnowledgeGraph.getCurriculumForTopic(topic);
        return res.json({ success: true, curriculum });
    } catch (err) {
        console.error('[ecosync] /curriculum/generate error:', err);
        return res.status(500).json({ success: false, error: err.message });
    }
});

// -------------------------------------------------------------
// POST /api/edusync/teacher-coach
// AI Pedagogical Coaching for Teachers based on Class Telemetry
// -------------------------------------------------------------
router.post('/teacher-coach', async (req, res) => {
    try {
        const { topic } = req.body;
        const coachingResult = await EcoSyncEngine.generateTeacherCoaching({
            teacherId: req.userId,
            topic
        });
        return res.json(coachingResult);
    } catch (err) {
        console.error('[ecosync] /teacher-coach error:', err);
        return res.status(500).json({ success: false, error: 'Failed to generate teacher coaching guidance' });
    }
});

// -------------------------------------------------------------
// GET /api/edusync/class-telemetry
// Closed-loop Class Telemetry & Prerequisite Gap Heatmap
// -------------------------------------------------------------
router.get('/class-telemetry', (req, res) => {
    try {
        let StudentIntelligenceEngine = null;
        try {
            StudentIntelligenceEngine = require('../services/studentIntelligenceEngine');
        } catch (_) {}

        const analytics = StudentIntelligenceEngine
            ? StudentIntelligenceEngine.getClassAnalyticsSummary()
            : { totalStudents: 0, strugglingConcepts: [], classMasteryHeatmap: [] };

        return res.json({ success: true, analytics });
    } catch (err) {
        console.error('[ecosync] /class-telemetry error:', err);
        return res.status(500).json({ success: false, error: 'Failed to retrieve class telemetry' });
    }
});

// -------------------------------------------------------------
// 10. SPACED REPETITION (SM-2) & DAILY RETENTION REVIEW QUEUE
// GET /api/edusync/daily-revision
// -------------------------------------------------------------
router.get('/daily-revision', optionalAuth, (req, res) => {
    try {
        const SpacedRepetitionEngine = require('../services/mastery/spacedRepetitionEngine');
        const userId = req.userId || 'guest';
        const limit = Math.min(20, Math.max(1, Number(req.query.limit) || 5));
        const queue = SpacedRepetitionEngine.getDailyReviewQueue(userId, limit);

        return res.json({
            success: true,
            count: queue.length,
            queue,
            userId
        });
    } catch (err) {
        console.error('[ecosync] /daily-revision error:', err);
        return res.status(500).json({ success: false, error: 'Failed to retrieve daily revision queue' });
    }
});

// -------------------------------------------------------------
// POST /api/edusync/daily-revision/complete
// -------------------------------------------------------------
router.post('/daily-revision/complete', optionalAuth, (req, res) => {
    try {
        const SpacedRepetitionEngine = require('../services/mastery/spacedRepetitionEngine');
        const userId = req.userId || 'guest';
        const { conceptId, quality = 4 } = req.body;

        if (!conceptId) {
            return res.status(400).json({ success: false, error: 'conceptId is required' });
        }

        const updatedSchedule = SpacedRepetitionEngine.recordReviewCompletion(userId, conceptId, Number(quality));
        return res.json({
            success: true,
            schedule: updatedSchedule
        });
    } catch (err) {
        console.error('[ecosync] /daily-revision/complete error:', err);
        return res.status(500).json({ success: false, error: 'Failed to record revision completion' });
    }
});

module.exports = router;
