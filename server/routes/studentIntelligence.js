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

// Auth helper
function optionalAuth(req, res, next) {
    try {
        const jwt = require('jsonwebtoken');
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

    // Fallback: Cryptographically signed random anonymous guest identity
    const crypto = require('crypto');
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

    req.user = { id: guestId, role: 'guest', name: 'Student Learner' };
    req.userId = guestId;
    next();
}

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

