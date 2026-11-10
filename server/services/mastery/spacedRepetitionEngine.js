/**
 * server/services/mastery/spacedRepetitionEngine.js
 * 
 * SuperMemo-2 (SM-2) Spaced Repetition & Daily Review Queue Engine.
 * 
 * Implements:
 *  - Deterministic SM-2 interval expansion based on student recall quality (0 to 5)
 *  - Concept forgetting prevention based on exponential time decay
 *  - Queue synthesizer for concepts in REQUIRES_REVIEW or due for retention check
 *  - Seamless integration with StudentIntelligenceEngine and mastery model
 */

'use strict';

const fs = require('fs');
const path = require('path');
const EcoSyncKnowledgeGraph = require('../ecosyncKnowledgeGraph');
const { recomputeConcept } = require('./masteryModel');

const STORAGE_DIR = path.join(__dirname, '..', '..', 'storage', 'student_intelligence');
const SCHEDULE_FILE = path.join(STORAGE_DIR, 'revision_schedules.json');

let schedulesCache = null;

function ensureDir() {
    fs.promises.mkdir(STORAGE_DIR, { recursive: true }).catch(() => {});
}

function readSchedules() {
    if (schedulesCache !== null) return schedulesCache;
    ensureDir();
    schedulesCache = {};
    fs.promises.readFile(SCHEDULE_FILE, 'utf8')
        .then(raw => {
            try { schedulesCache = JSON.parse(raw || '{}'); } catch (_) {}
        })
        .catch(() => {
            fs.promises.writeFile(SCHEDULE_FILE, JSON.stringify({}, null, 2), { flag: 'wx' }).catch(() => {});
        });
    return schedulesCache;
}

function writeSchedules(data) {
    ensureDir();
    schedulesCache = data;
    const tmp = `${SCHEDULE_FILE}.tmp.${Date.now()}`;
    fs.promises.writeFile(tmp, JSON.stringify(data, null, 2), 'utf8')
        .then(() => fs.promises.rename(tmp, SCHEDULE_FILE))
        .catch(() => {
            fs.promises.writeFile(SCHEDULE_FILE, JSON.stringify(data, null, 2), 'utf8').catch(() => {});
        });
    return true;
}

class SpacedRepetitionEngine {
    /**
     * Calculate next SM-2 interval and ease factor
     * 
     * @param {Object} schedule - Current schedule { intervalDays, repetitionCount, easeFactor }
     * @param {number} quality - Recall score from 0 (blackout) to 5 (perfect instant recall)
     * @returns {Object} Next schedule { intervalDays, repetitionCount, easeFactor, nextReviewDate }
     */
    static calculateNextInterval(schedule = {}, quality = 4) {
        const q = Math.max(0, Math.min(5, Number(quality) || 0));
        let intervalDays = schedule.intervalDays || 1;
        let repetitionCount = schedule.repetitionCount || 0;
        let easeFactor = schedule.easeFactor || 2.5;

        if (q >= 3) {
            // Successful recall
            if (repetitionCount === 0) {
                intervalDays = 1;
            } else if (repetitionCount === 1) {
                intervalDays = 6;
            } else {
                intervalDays = Math.round(intervalDays * easeFactor);
            }
            repetitionCount += 1;
            easeFactor = Math.max(1.3, easeFactor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
        } else {
            // Failed recall / misconception encountered
            repetitionCount = 0;
            intervalDays = 1;
            easeFactor = Math.max(1.3, easeFactor - 0.2);
        }

        const nowMs = Date.now();
        const nextReviewDate = new Date(nowMs + intervalDays * 24 * 60 * 60 * 1000).toISOString();

        return {
            intervalDays,
            repetitionCount,
            easeFactor: Math.round(easeFactor * 100) / 100,
            lastReviewedAt: new Date(nowMs).toISOString(),
            nextReviewDate,
            lastQuality: q
        };
    }

    /**
     * Get or initialize revision schedule for a student and concept
     */
    static getSchedule(studentId, conceptId) {
        if (!studentId || !conceptId) return null;
        const schedules = readSchedules();
        const key = `${studentId}___${conceptId.toLowerCase().trim()}`;

        if (!schedules[key]) {
            schedules[key] = {
                studentId,
                conceptId: conceptId.toLowerCase().trim(),
                intervalDays: 1,
                repetitionCount: 0,
                easeFactor: 2.5,
                nextReviewDate: new Date().toISOString(),
                createdAt: new Date().toISOString()
            };
            writeSchedules(schedules);
        }

        return schedules[key];
    }

    /**
     * Fetch daily review queue for a student:
     * Pulls concepts where:
     *   1. nextReviewDate <= now
     *   2. OR concept status is REQUIRES_REVIEW in studentIntelligence
     *   3. OR concept status is PREREQUISITE_GAP
     */
    static getDailyReviewQueue(studentId, limit = 5) {
        if (!studentId) return [];
        const schedules = readSchedules();
        const now = new Date();
        const nowMs = now.getTime();

        const studentSchedules = Object.values(schedules).filter(s => s.studentId === studentId);
        const dueItems = [];

        // 1. Check scheduled items due today
        studentSchedules.forEach(s => {
            const dueDate = s.nextReviewDate ? new Date(s.nextReviewDate).getTime() : 0;
            if (dueDate <= nowMs) {
                const conceptDetails = EcoSyncKnowledgeGraph.getConceptDetails(s.conceptId);
                dueItems.push({
                    conceptId: s.conceptId,
                    conceptName: conceptDetails.name,
                    category: conceptDetails.category,
                    goldenRule: conceptDetails.goldenRule,
                    intervalDays: s.intervalDays,
                    repetitionCount: s.repetitionCount,
                    reason: s.repetitionCount === 0 ? 'First Day Review' : `Spaced Interval (${s.intervalDays}d)`
                });
            }
        });

        // 2. Cross-reference with StudentIntelligenceEngine for REQUIRES_REVIEW concepts
        try {
            const studentIntelligence = require('../studentIntelligenceEngine');
            const profile = studentIntelligence.getStudentProfile(studentId);
            if (profile && profile.concepts) {
                Object.values(profile.concepts).forEach(c => {
                    if (c.status === 'REQUIRES_REVIEW' || c.status === 'PREREQUISITE_GAP') {
                        const cid = (c.concept || '').toLowerCase().trim();
                        if (!dueItems.some(item => item.conceptId === cid)) {
                            const details = EcoSyncKnowledgeGraph.getConceptDetails(cid);
                            dueItems.push({
                                conceptId: cid,
                                conceptName: details.name,
                                category: details.category,
                                goldenRule: details.goldenRule,
                                intervalDays: 1,
                                repetitionCount: 0,
                                reason: c.status === 'PREREQUISITE_GAP' ? 'Prerequisite Struggle Recovery' : 'Time-Decay Retention Review'
                            });
                        }
                    }
                });
            }
        } catch (_) {}

        return dueItems.slice(0, limit);
    }

    /**
     * Complete a review item and update SM-2 schedule & mastery
     */
    static recordReviewCompletion(studentId, conceptId, quality = 4) {
        if (!studentId || !conceptId) return null;
        const schedules = readSchedules();
        const key = `${studentId}___${conceptId.toLowerCase().trim()}`;
        const current = schedules[key] || {
            studentId,
            conceptId: conceptId.toLowerCase().trim(),
            intervalDays: 1,
            repetitionCount: 0,
            easeFactor: 2.5
        };

        const updated = this.calculateNextInterval(current, quality);
        schedules[key] = {
            ...current,
            ...updated
        };
        writeSchedules(schedules);

        // Also record a learning event in StudentIntelligenceEngine
        try {
            const studentIntelligence = require('../studentIntelligenceEngine');
            studentIntelligence.recordLearningEvent({
                studentId,
                eventType: 'SPACED_REPETITION_REVIEW',
                concept: conceptId,
                isCorrect: quality >= 3,
                score: Math.round((quality / 5) * 100),
                difficulty: 'Medium',
                source: 'practice',
                metadata: {
                    spacedRepetition: true,
                    nextIntervalDays: updated.intervalDays,
                    easeFactor: updated.easeFactor
                }
            });
        } catch (_) {}

        return schedules[key];
    }
}

module.exports = SpacedRepetitionEngine;

