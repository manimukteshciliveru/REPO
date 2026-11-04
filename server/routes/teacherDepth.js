/**
 * server/routes/teacherDepth.js
 *
 * Teacher Depth Analysis REST API
 * Mount: /api/teacher-depth
 *
 * Routes:
 *   POST /api/teacher-depth/analyze       — Analyze lecture transcript (10-dim scoring)
 *   GET  /api/teacher-depth/profile       — Teacher's full profile + rolling averages
 *   GET  /api/teacher-depth/session/:id   — Fetch a past analysis session
 *   GET  /api/teacher-depth/sessions      — List teacher's recent sessions
 *   GET  /api/teacher-depth/ledger        — Class-level curriculum coverage ledger
 *   GET  /api/teacher-depth/dimensions    — Scoring rubric dimension definitions
 */

'use strict';

const express = require('express');
const router = express.Router();
const TeacherDepthEngine = require('../services/teacherDepthEngine');
const { defaultQueue } = require('../services/queue/jobQueue');

// Register async background worker for teacher depth analysis
defaultQueue.registerWorker('TEACHER_DEPTH_ANALYSIS', async (job, { setProgress, complete }) => {
    setProgress('TRANSCRIBING', 20);
    setProgress('EVALUATING', 60);
    const result = await TeacherDepthEngine.analyzeDepth(job.payload);
    setProgress('GENERATING_MCQS', 85);
    complete({
        ...result,
        resultUrl: `/api/teacher-depth/session/${result.sessionId}`
    });
});

// Reuse auth middleware
const authMiddleware = require('../middleware/authMiddleware');

// All routes require a logged-in teacher or admin
router.use(authMiddleware);

// ─── POST /api/teacher-depth/analyze ────────────────────────────────────────
router.post('/analyze', async (req, res) => {
    try {
        const {
            transcript,
            topic,
            className,
            level = 'intermediate',
            durationSec = 0,
            audioTitle = ''
        } = req.body;

        // Basic validation
        if (!transcript || typeof transcript !== 'string' || transcript.trim().length < 50) {
            return res.status(400).json({
                success: false,
                error: 'Transcript is required and must be at least 50 characters.'
            });
        }
        if (!topic || !topic.trim()) {
            return res.status(400).json({ success: false, error: 'Topic is required.' });
        }
        if (!className || !className.trim()) {
            return res.status(400).json({ success: false, error: 'Class name is required.' });
        }

        const teacherId   = String(req.user.id || req.user._id);
        const teacherName = req.user.name || req.user.username || 'Teacher';

        const result = await TeacherDepthEngine.analyzeDepth({
            transcript,
            topic: topic.trim(),
            className: className.trim(),
            teacherId,
            teacherName,
            level,
            durationSec: Number(durationSec) || 0,
            audioTitle: audioTitle.trim()
        });

        if (!result.success) {
            return res.status(400).json(result);
        }

        return res.json(result);
    } catch (err) {
        console.error('[teacherDepth] /analyze error:', err);
        return res.status(500).json({ success: false, error: 'Analysis pipeline error', details: err.message });
    }
});

// ─── POST /api/teacher-depth/sessions (Async Job Submission) ─────────────────
router.post('/sessions', async (req, res) => {
    try {
        const {
            transcript,
            topic,
            className,
            level = 'intermediate',
            durationSec = 0,
            audioTitle = ''
        } = req.body;

        if (!transcript || typeof transcript !== 'string' || transcript.trim().length < 50) {
            return res.status(400).json({
                success: false,
                error: 'Transcript is required and must be at least 50 characters.'
            });
        }

        const teacherId   = String(req.user?.id || req.user?._id || 'teacher_default');
        const teacherName = req.user?.name || req.user?.username || 'Teacher';

        const jobHandle = await defaultQueue.addJob('TEACHER_DEPTH_ANALYSIS', {
            transcript,
            topic: (topic || 'General Topic').trim(),
            className: (className || 'General Class').trim(),
            teacherId,
            teacherName,
            level,
            durationSec: Number(durationSec) || 0,
            audioTitle: (audioTitle || '').trim()
        });

        return res.status(202).json({
            success: true,
            status: 'QUEUED',
            jobId: jobHandle.jobId,
            pollUrl: jobHandle.pollUrl,
            streamUrl: jobHandle.streamUrl
        });
    } catch (err) {
        console.error('[teacherDepth] /sessions error:', err);
        return res.status(500).json({ success: false, error: 'Job creation failed', details: err.message });
    }
});

// ─── GET /api/teacher-depth/profile ─────────────────────────────────────────
router.get('/profile', async (req, res) => {
    try {
        const teacherId = String(req.user.id || req.user._id);
        const profile   = await TeacherDepthEngine.getTeacherProfile(teacherId);
        if (!profile) {
            return res.json({ success: true, profile: null, message: 'No analysis sessions found yet.' });
        }
        return res.json({ success: true, profile });
    } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});

// ─── GET /api/teacher-depth/session/:id ──────────────────────────────────────
router.get('/session/:id', async (req, res) => {
    try {
        const session = await TeacherDepthEngine.getSession(req.params.id);
        if (!session) {
            return res.status(404).json({ success: false, error: 'Session not found.' });
        }
        // Ownership check
        const teacherId = String(req.user.id || req.user._id);
        if (session.teacherId !== teacherId && req.user.role !== 'admin') {
            return res.status(403).json({ success: false, error: 'Access denied.' });
        }
        return res.json({ success: true, session });
    } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});

// ─── POST /api/teacher-depth/sessions/:id/dispute ───────────────────────────
router.post('/sessions/:id/dispute', async (req, res) => {
    try {
        const teacherId = String(req.user.id || req.user._id);
        const session = await TeacherDepthEngine.getSession(req.params.id);
        if (!session) {
            return res.status(404).json({ success: false, error: 'Session not found.' });
        }
        if (session.teacherId !== teacherId && req.user.role !== 'admin') {
            return res.status(403).json({ success: false, error: 'Access denied.' });
        }

        const { comment, disputedDimension } = req.body;
        if (!comment || !comment.trim()) {
            return res.status(400).json({ success: false, error: 'Dispute comment is required.' });
        }

        const dispute = await TeacherDepthEngine.submitDispute(req.params.id, teacherId, {
            comment,
            disputedDimension
        });

        return res.json({
            success: true,
            dispute,
            message: 'Dispute ticket submitted successfully for human review.'
        });
    } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});

// ─── GET /api/teacher-depth/sessions ─────────────────────────────────────────
router.get('/sessions', async (req, res) => {
    try {
        const teacherId = String(req.user.id || req.user._id);
        const limit     = Math.min(50, parseInt(req.query.limit, 10) || 10);
        const sessions  = await TeacherDepthEngine.getTeacherSessions(teacherId, limit);
        return res.json({ success: true, sessions });
    } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});

// ─── GET /api/teacher-depth/ledger ────────────────────────────────────────────
router.get('/ledger', async (req, res) => {
    try {
        const teacherId  = String(req.user.id || req.user._id);
        const className  = req.query.class || null;
        const ledger     = await TeacherDepthEngine.getClassLedger(teacherId, className);
        return res.json({ success: true, ledger });
    } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});

// ─── GET /api/teacher-depth/dimensions ────────────────────────────────────────
router.get('/dimensions', (_req, res) => {
    try {
        res.set('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
        return res.json({
            success: true,
            dimensions: TeacherDepthEngine.getDimensionDefinitions()
        });
    } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});


// ─── POST /api/teacher-depth/generate-quiz ───────────────────────────────────
// Automatically synthesize and store a live assessment in Prisma from lecture topics
router.post('/generate-quiz', async (req, res) => {
    try {
        const {
            sessionId,
            topic,
            className,
            mode = 'covered', // 'covered' | 'missed' | 'full'
            concepts = [],
            questionCount = 5,
            difficulty = 'Medium'
        } = req.body;

        if (!topic || !topic.trim()) {
            return res.status(400).json({ success: false, error: 'Topic is required.' });
        }
        if (!className || !className.trim()) {
            return res.status(400).json({ success: false, error: 'Class name is required.' });
        }

        const teacherId = String(req.user.id || req.user._id);
        const prisma = require('../lib/prisma');

        // Extract concepts & transcript from session if available
        let targetConcepts = Array.isArray(concepts) ? [...concepts] : [];
        let transcript = '';
        if (sessionId) {
            const session = TeacherDepthEngine.getSession(sessionId);
            if (session) {
                transcript = session.transcript || '';
                if (targetConcepts.length === 0) {
                    if (mode === 'missed') {
                        targetConcepts = session.coverageGaps?.missed || [];
                    } else if (mode === 'covered') {
                        targetConcepts = session.coverageGaps?.covered || [];
                    }
                }
            }
        }
        if (targetConcepts.length === 0) {
            targetConcepts = [topic.trim()];
        }

        // Synthesize Prerequisite-Aware questions using Context Hierarchy
        const questions = await TeacherDepthEngine.generatePrerequisiteAwareMCQs({
            teacherId,
            className: className.trim(),
            currentUnit: req.body.unit || 'Current Unit',
            currentTopic: topic.trim(),
            count: Math.min(15, Math.max(3, parseInt(questionCount, 10) || 5)),
            difficulty: difficulty || 'Medium',
            prerequisiteThreshold: 0.70
        });

        // Generate unique 6-digit join code
        let joinCode;
        for (let attempt = 0; attempt < 10; attempt++) {
            const candidate = Math.floor(100000 + Math.random() * 900000).toString();
            const exists = await prisma.quiz.findUnique({ where: { joinCode: candidate } });
            if (!exists) {
                joinCode = candidate;
                break;
            }
        }
        if (!joinCode) joinCode = Date.now().toString().slice(-6);

        const quizTitle = `${topic.trim()} — ${mode === 'missed' ? 'Catch-Up Quiz' : 'Lecture Assessment'} (${className.trim()})`;
        const quizDescription = `Generated from Teacher Depth Analysis for ${className.trim()}. Focus: ${mode === 'missed' ? 'Missed concepts reinforcement' : 'Core lecture mastery'}. Concepts: ${targetConcepts.slice(0, 4).join(', ')}`;

        const newQuiz = await prisma.quiz.create({
            data: {
                title: quizTitle,
                description: quizDescription,
                questions,
                createdById: teacherId,
                isActive: true,
                isTemplate: false,
                joinCode,
                difficulty: difficulty || 'Medium',
                timerPerQuestion: 30,
                duration: 0,
                timerType: 'timePerQuestion',
                accessType: 'private'
            }
        });

        return res.json({
            success: true,
            quiz: {
                id: newQuiz.id,
                title: newQuiz.title,
                joinCode: newQuiz.joinCode,
                questionsCount: questions.length,
                difficulty: newQuiz.difficulty
            },
            message: `Quiz generated successfully with PIN: ${newQuiz.joinCode}`
        });
    } catch (err) {
        console.error('[teacherDepth] /generate-quiz error:', err);
        return res.status(500).json({ success: false, error: 'Failed to generate quiz', details: err.message });
    }
});

module.exports = router;

