/**
 * server/routes/studentIntelligence.js
 *
 * Student Learning Intelligence & Knowledge Profile REST API
 * Mount: /api/student-intelligence
 */

'use strict';

const express = require('express');
const router = express.Router();
const StudentIntelligenceEngine = require('../services/studentIntelligenceEngine');

const { optionalAuth } = require('../middleware/optionalAuth');

router.use(optionalAuth);

// ─── GET /api/student-intelligence/profile ────────────────────────────────────
router.get('/profile', async (req, res) => {
    try {
        const studentId = req.query.studentId || req.userId;
        const profile = await StudentIntelligenceEngine.getStudentProfileAsync(studentId);
        return res.json({ success: true, profile });
    } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});

// ─── POST /api/student-intelligence/event ─────────────────────────────────────
router.post('/event', async (req, res) => {
    try {
        const studentId = req.userId;
        const studentName = req.user?.name || req.user?.username || 'Student';
        const {
            eventType, concept, unit, isCorrect, difficulty,
            cognitiveLevel, timeTakenSec, hintsUsed, selectedOption,
            correctOption, score, source, metadata
        } = req.body;

        if (!concept) {
            return res.status(400).json({ success: false, error: 'concept is required' });
        }

        const updated = await StudentIntelligenceEngine.recordLearningEventAsync({
            studentId,
            studentName,
            eventType: eventType || 'ACTIVITY_COMPLETED',
            concept,
            unit,
            isCorrect: typeof isCorrect === 'boolean' ? isCorrect : null,
            difficulty: difficulty || 'Medium',
            cognitiveLevel: cognitiveLevel || 'Understand',
            timeTakenSec: Number(timeTakenSec) || 0,
            hintsUsed: Number(hintsUsed) || 0,
            selectedOption,
            correctOption,
            score,
            source: source || 'quiz',
            metadata
        });

        return res.json({ success: true, concept: updated });
    } catch (err) {
        if (err.code === 'DATABASE_OFFLINE' || err.statusCode === 503) {
            return res.status(503).json({ success: false, error: err.message, code: 'DATABASE_OFFLINE' });
        }
        return res.status(500).json({ success: false, error: err.message });
    }
});

// ─── GET /api/student-intelligence/class-summary ──────────────────────────────
router.get('/class-summary', (req, res) => {
    try {
        const summary = StudentIntelligenceEngine.getClassAnalyticsSummary();
        return res.json({ success: true, summary });
    } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});

module.exports = router;

