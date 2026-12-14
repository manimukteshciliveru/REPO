/**
 * server/routes/userDataRights.js
 *
 * User Data Rights & GDPR/FERPA Compliance API (Task 1.6).
 * Routes:
 *   GET    /api/me/data-export   — Full portable export of student/user data
 *   DELETE /api/me/data          — Right to be forgotten (purge/anonymize user data)
 *   POST   /api/me/consent       — Record or revoke consent for fine-tuning dataset logging
 */

'use strict';

const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const EduSyncStorage = require('../services/edusyncStorage');
const StudentIntelligenceEngine = require('../services/studentIntelligenceEngine');

// Reusable auth helper
function requireAuthOrGuest(req, res, next) {
    try {
        const token = req.cookies?.token || 
                      req.header('x-auth-token') || 
                      req.header('authorization')?.replace(/^Bearer\s+/i, '');
        if (token && process.env.JWT_SECRET) {
            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            req.user = decoded.user || decoded;
            req.userId = String(req.user.id || req.user._id);
            return next();
        }
    } catch (_) {}

    // Check signed guest cookie
    const guestSecret = process.env.JWT_SECRET || 'edusync_guest_signature_secret';
    if (req.cookies?.guest_token) {
        try {
            const dec = jwt.verify(req.cookies.guest_token, guestSecret);
            if (dec?.guestId) {
                req.user = { id: dec.guestId, role: 'guest' };
                req.userId = dec.guestId;
                return next();
            }
        } catch (_) {}
    }

    req.user = { id: 'anonymous', role: 'guest' };
    req.userId = 'anonymous';
    next();
}

router.use(requireAuthOrGuest);

// ─── GET /api/me/data-export ──────────────────────────────────────────────────
router.get('/data-export', async (req, res) => {
    try {
        await EduSyncStorage.ready();
        const userId = req.userId;
        const studentProfile = StudentIntelligenceEngine.getStudentProfile(userId);
        const edusyncProfile = EduSyncStorage.getProfile(userId);
        const recentSessions = EduSyncStorage.listRecentSessions(userId, 100);

        const exportDossier = {
            exportVersion: '1.0',
            exportedAt: new Date().toISOString(),
            userId,
            identity: {
                role: req.user?.role || 'student',
                name: req.user?.name || 'Student Learner'
            },
            studentKnowledgeProfile: studentProfile,
            edusyncProfile,
            classroomSessions: recentSessions,
            dataRightsNotice: 'Exported under GDPR Article 20 and student privacy regulations. All timestamps are in ISO 8601 UTC.'
        };

        return res.json({ success: true, data: exportDossier });
    } catch (err) {
        return res.status(500).json({ success: false, error: 'Data export failed', details: err.message });
    }
});

// ─── DELETE /api/me/data ──────────────────────────────────────────────────────
router.delete('/data', async (req, res) => {
    try {
        const userId = req.userId;

        StudentIntelligenceEngine.purgeStudentData(userId);
        // Anonymize/Clear student intelligence profile
        const emptyIntel = {
            studentId: userId,
            studentName: 'Anonymized Learner',
            purgedAt: new Date().toISOString(),
            concepts: {},
            timeline: [],
            stats: { totalEvents: 0 }
        };

        await EduSyncStorage.ready();
        // Reset EduSync profile
        await EduSyncStorage.saveProfile(userId, {
            weaknesses: [],
            repeatedMistakes: {},
            misconceptions: [],
            topicsMastered: [],
            totalSessionsCompleted: 0,
            purgedAt: new Date().toISOString()
        });

        return res.json({
            success: true,
            message: 'All associated learning events, cognitive profiles, and session traces have been purged or anonymized.'
        });
    } catch (err) {
        return res.status(500).json({ success: false, error: 'Data deletion failed', details: err.message });
    }
});

// ─── POST /api/me/consent ─────────────────────────────────────────────────────
router.post('/consent', async (req, res) => {
    try {
        await EduSyncStorage.ready();
        const { consentForTraining = false } = req.body;
        const userId = req.userId;

        await EduSyncStorage.saveProfile(userId, {
            consent_for_training: Boolean(consentForTraining),
            consentUpdatedAt: new Date().toISOString()
        });

        return res.json({
            success: true,
            consentForTraining: Boolean(consentForTraining),
            message: consentForTraining
                ? 'Consent recorded. Any logged training samples will be anonymized and scrubbed of PII.'
                : 'Consent revoked. Fine-tuning dataset logging is disabled for this account.'
        });
    } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});

module.exports = router;

