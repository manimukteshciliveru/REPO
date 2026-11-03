/**
 * server/services/studentIntelligenceEngine.js
 *
 * Student Learning Intelligence & Knowledge Profile Engine
 * ─────────────────────────────────────────────────────────────────────────────
 * Implements a research-grade student knowledge tracing system based on:
 *   1. Multi-source Learning Evidence Ingestion (Quizzes, Assignments, Games, Practice)
 *   2. 9-State Concept Knowledge Lifecycle:
 *      NOT_STARTED -> INTRODUCED -> LEARNING -> DEVELOPING -> PRACTICING ->
 *      PROFICIENT -> MASTERED -> REQUIRES_REVIEW -> PREREQUISITE_GAP
 *   3. Multi-Factor Evidence-Based Mastery Formula:
 *      30% Recent + 20% Historical + 15% Difficulty-Adjusted + 15% Consistency +
 *      10% Assignment Performance + 10% Game/Application Performance
 *   4. Bloom's Cognitive Level Telemetry (Remember, Understand, Apply, Analyze, Evaluate)
 *   5. Recurring Misconception & Distractor Pattern Analysis
 *   6. Explainable Audit Trail ("Why is concept score = X%?")
 *   7. Closed-loop Teacher Class-Level Aggregated Telemetry
 */

'use strict';

const fs = require('fs');
const path = require('path');
const EcoSyncKnowledgeGraph = require('./ecosyncKnowledgeGraph');
const { recomputeConcept } = require('./mastery/masteryModel');
const { KNOWLEDGE_STATES, deriveKnowledgeState } = require('./mastery/stateMachine');

const STORAGE_DIR = path.join(__dirname, '..', 'storage', 'student_intelligence');
const PROFILES_FILE = path.join(STORAGE_DIR, 'student_knowledge_profiles.json');
const EVENTS_FILE   = path.join(STORAGE_DIR, 'learning_events.jsonl');

let profilesCache = null;

function ensureDir() {
    fs.promises.mkdir(STORAGE_DIR, { recursive: true }).catch(() => {});
}

function readProfiles() {
    if (profilesCache !== null) return profilesCache;
    ensureDir();
    profilesCache = {};
    fs.promises.readFile(PROFILES_FILE, 'utf8')
        .then(raw => {
            try { profilesCache = JSON.parse(raw || '{}'); } catch (_) {}
        })
        .catch(() => {
            fs.promises.writeFile(PROFILES_FILE, JSON.stringify({}, null, 2), { flag: 'wx' }).catch(() => {});
        });
    return profilesCache;
}

function writeProfiles(data) {
    ensureDir();
    profilesCache = data;
    const tmp = `${PROFILES_FILE}.tmp.${Date.now()}`;
    fs.promises.writeFile(tmp, JSON.stringify(data, null, 2), 'utf8')
        .then(() => fs.promises.rename(tmp, PROFILES_FILE))
        .catch(() => {
            fs.promises.writeFile(PROFILES_FILE, JSON.stringify(data, null, 2), 'utf8').catch(() => {});
        });
    return true;
}
}

function appendEvent(event) {
    ensureDir();
    try {
        const line = JSON.stringify({
            ...event,
            timestamp: event.timestamp || new Date().toISOString()
        }) + '\n';
        fs.promises.appendFile(EVENTS_FILE, line, 'utf8').catch(() => {});
    } catch (_) {}
}

// ─── 9 Knowledge Status Enums ────────────────────────────────────────────────
const KNOWLEDGE_STATUS = KNOWLEDGE_STATES;

class StudentIntelligenceEngine {

    /**
     * Ingest a single learning event from any platform activity:
     * - QUIZ_ATTEMPT, QUESTION_ANSWERED
     * - ASSIGNMENT_SUBMISSION
     * - GAME_ROUND_COMPLETED
     * - PRACTICE_DRILL
     */
    static recordLearningEvent({
        studentId,
        studentName = 'Learner',
        eventType,
        concept,
        unit = 'General',
        isCorrect = null,
        difficulty = 'Medium', // Easy | Medium | Hard
        cognitiveLevel = 'Understand', // Remember | Understand | Apply | Analyze | Evaluate
        timeTakenSec = 0,
        hintsUsed = 0,
        selectedOption = null,
        correctOption = null,
        score = null,
        source = 'quiz', // 'quiz' | 'assignment' | 'game' | 'practice'
        metadata = {}
    }) {
        if (!studentId || !concept) return null;

        const canonicalConcept = concept.trim();
        appendEvent({
            studentId, studentName, eventType, concept: canonicalConcept,
            unit, isCorrect, difficulty, cognitiveLevel, timeTakenSec, hintsUsed,
            selectedOption, correctOption, score, source, metadata
        });

        const profiles = readProfiles();
        if (!profiles[studentId]) {
            profiles[studentId] = {
                studentId,
                studentName,
                createdAt: new Date().toISOString(),
                concepts: {},
                timeline: [],
                stats: { totalEvents: 0, quizzesAttempted: 0, assignmentsCompleted: 0, gamesPlayed: 0 }
            };
        }

        const profile = profiles[studentId];
        profile.studentName = studentName;
        profile.stats.totalEvents = (profile.stats.totalEvents || 0) + 1;

        if (source === 'quiz') profile.stats.quizzesAttempted = (profile.stats.quizzesAttempted || 0) + 1;
        if (source === 'assignment') profile.stats.assignmentsCompleted = (profile.stats.assignmentsCompleted || 0) + 1;
        if (source === 'game') profile.stats.gamesPlayed = (profile.stats.gamesPlayed || 0) + 1;

        // Initialize concept record if new
        if (!profile.concepts[canonicalConcept]) {
            profile.concepts[canonicalConcept] = {
                concept: canonicalConcept,
                unit,
                masteryScore: 50,
                status: KNOWLEDGE_STATUS.INTRODUCED,
                attempts: 0,
                correctCount: 0,
                recentWindow: [], // last 5 attempts (boolean)
                historicalAccuracy: 0,
                events: [], // detailed event stream for time-decayed mastery model
                difficultyBreakdown: {
                    easy: { attempts: 0, correct: 0 },
                    medium: { attempts: 0, correct: 0 },
                    hard: { attempts: 0, correct: 0 }
                },
                cognitiveLevels: {
                    Remember: { attempts: 0, correct: 0 },
                    Understand: { attempts: 0, correct: 0 },
                    Apply: { attempts: 0, correct: 0 },
                    Analyze: { attempts: 0, correct: 0 },
                    Evaluate: { attempts: 0, correct: 0 }
                },
                sources: [],
                misconceptions: [],
                distractorErrors: {},
                lastAttemptedAt: new Date().toISOString()
            };
        }

        const c = profile.concepts[canonicalConcept];
        c.unit = unit || c.unit;
        c.lastAttemptedAt = new Date().toISOString();
        if (!c.sources.includes(source)) c.sources.push(source);
        if (!Array.isArray(c.events)) c.events = [];

        // Update accuracy telemetry if question answered
        if (isCorrect !== null) {
            c.attempts += 1;
            if (isCorrect) c.correctCount += 1;

            // Rolling recent window (max 5)
            c.recentWindow.push(isCorrect ? 1 : 0);
            if (c.recentWindow.length > 5) c.recentWindow.shift();

            // Append to events stream for empirical mastery calculation
            c.events.push({
                isCorrect,
                difficulty: (difficulty || 'medium').toLowerCase(),
                source,
                cognitiveLevel: cognitiveLevel || 'Understand',
                score,
                timestamp: new Date().toISOString()
            });
            if (c.events.length > 100) c.events.shift();

            // Difficulty breakdown
            const diffKey = (difficulty || 'medium').toLowerCase();
            if (c.difficultyBreakdown[diffKey]) {
                c.difficultyBreakdown[diffKey].attempts += 1;
                if (isCorrect) c.difficultyBreakdown[diffKey].correct += 1;
            }

            // Cognitive level breakdown
            const cogKey = cognitiveLevel || 'Understand';
            if (c.cognitiveLevels[cogKey]) {
                c.cognitiveLevels[cogKey].attempts += 1;
                if (isCorrect) c.cognitiveLevels[cogKey].correct += 1;
            }

            // Track distractor choice if incorrect
            if (!isCorrect && selectedOption) {
                c.distractorErrors[selectedOption] = (c.distractorErrors[selectedOption] || 0) + 1;
                if (c.distractorErrors[selectedOption] >= 2) {
                    const trapName = `Repeatedly selects "${selectedOption}" when answering ${canonicalConcept}`;
                    if (!c.misconceptions.includes(trapName)) c.misconceptions.push(trapName);
                }
            }
        }

        // Recalculate Multi-Factor Mastery Score
        this._recomputeConceptMastery(c);

        // Add to chronological timeline (keep last 30)
        profile.timeline.unshift({
            timestamp: new Date().toISOString(),
            eventType,
            concept: canonicalConcept,
            source,
            isCorrect,
            unit
        });
        profile.timeline = profile.timeline.slice(0, 30);
        profile.updatedAt = new Date().toISOString();

        writeProfiles(profiles);
        return c;
    }

    /**
     * Multi-Factor Mastery Score Formula:
     * Integrates time decay, difficulty scaling, consistency, and multi-source evidence
     * via masteryModel and determines deterministic status via stateMachine.
     */
    static _recomputeConceptMastery(conceptData) {
        if (!conceptData.attempts || conceptData.attempts === 0) {
            conceptData.masteryScore = 50;
            conceptData.status = KNOWLEDGE_STATUS.NOT_STARTED;
            conceptData.contributions = [];
            conceptData.auditText = 'No attempts recorded. Baseline score: 50%.';
            return;
        }

        // Prepare events array: use stored events or reconstruct from telemetry breakdown
        let events = Array.isArray(conceptData.events) && conceptData.events.length > 0
            ? conceptData.events
            : [];

        if (events.length === 0 && conceptData.attempts > 0) {
            // Reconstruct synthetic events from breakdown if legacy profile
            const now = Date.now();
            const recent = conceptData.recentWindow || [];
            recent.forEach((isCorr, idx) => {
                events.push({
                    isCorrect: Boolean(isCorr),
                    difficulty: 'medium',
                    source: conceptData.sources?.[0] || 'quiz',
                    timestamp: new Date(now - (recent.length - idx) * 60000).toISOString()
                });
            });
        }

        const masteryEval = recomputeConcept(events, new Date());
        conceptData.masteryScore = masteryEval.score;
        conceptData.rawScore = masteryEval.rawScore;
        conceptData.contributions = masteryEval.contributions;
        conceptData.effectiveWeights = masteryEval.effectiveWeights;
        conceptData.factors = masteryEval.factors;
        conceptData.auditText = masteryEval.auditText;

        // Historical accuracy percentage
        conceptData.historicalAccuracy = conceptData.attempts > 0
            ? Math.round((conceptData.correctCount / conceptData.attempts) * 100)
            : 50;

        // Determine precise 9-state knowledge lifecycle
        const stateEval = deriveKnowledgeState({
            n: conceptData.attempts,
            score: conceptData.masteryScore,
            activeRemediation: Boolean(conceptData.activeRemediation),
            confirmedMisconceptions: conceptData.misconceptions?.length || 0,
            historicalAccuracy: conceptData.historicalAccuracy,
            recentAccuracy: masteryEval.factors.R ?? (conceptData.recentWindow?.length ? Math.round((conceptData.recentWindow.reduce((a,b)=>a+b,0)/conceptData.recentWindow.length)*100) : 50),
            distinctSources: conceptData.sources?.length || 1,
            studentPrerequisiteGap: Boolean(conceptData.studentPrerequisiteGap),
            teacherCoverageGap: Boolean(conceptData.teacherCoverageGap)
        });

        conceptData.status = stateEval.state;
        conceptData.statusReason = stateEval.reason;
        conceptData.studentPrerequisiteGap = stateEval.studentPrerequisiteGap;
        conceptData.teacherCoverageGap = stateEval.teacherCoverageGap;
    }

    /**
     * Retrieve full student knowledge profile with explainable audit trails
     */
    static getStudentProfile(studentId) {
        const profiles = readProfiles();
        const profile = profiles[studentId] || {
            studentId,
            studentName: 'Learner',
            concepts: {},
            timeline: [],
            stats: { totalEvents: 0 }
        };

        const conceptsList = Object.values(profile.concepts || {});

        const mastered = conceptsList.filter(c => c.status === KNOWLEDGE_STATUS.MASTERED || c.masteryScore >= 80);
        const developing = conceptsList.filter(c => c.status === KNOWLEDGE_STATUS.DEVELOPING || c.status === KNOWLEDGE_STATUS.LEARNING);
        const needsReview = conceptsList.filter(c => c.status === KNOWLEDGE_STATUS.REQUIRES_REVIEW || c.status === KNOWLEDGE_STATUS.PREREQUISITE_GAP || c.masteryScore < 55);

        // Overall average mastery
        const overallScore = conceptsList.length > 0
            ? Math.round(conceptsList.reduce((acc, c) => acc + c.masteryScore, 0) / conceptsList.length)
            : 70;

        // Generate explainable audits for each concept
        const conceptAudits = conceptsList.map(c => ({
            concept: c.concept,
            masteryScore: c.masteryScore,
            status: c.status,
            statusReason: c.statusReason || '',
            contributions: c.contributions || [],
            auditText: c.auditText || '',
            explanation: c.auditText || `Mastery computed from ${c.attempts} total attempts across ${c.sources.join(', ') || 'exercises'}. Recent 5-question accuracy is ${
                c.recentWindow.length > 0 ? Math.round((c.recentWindow.reduce((a,b)=>a+b,0)/c.recentWindow.length)*100) : 0
            }%, and historical accuracy is ${c.historicalAccuracy}%.`,
            cognitiveSummary: `Remember: ${this._pct(c.cognitiveLevels.Remember)}% | Understand: ${this._pct(c.cognitiveLevels.Understand)}% | Apply: ${this._pct(c.cognitiveLevels.Apply)}% | Analyze: ${this._pct(c.cognitiveLevels.Analyze)}%`,
            misconceptions: c.misconceptions
        }));

        return {
            studentId,
            studentName: profile.studentName,
            overallScore,
            stats: profile.stats,
            masteredConcepts: mastered.map(c => c.concept),
            developingConcepts: developing.map(c => c.concept),
            reviewConcepts: needsReview.map(c => c.concept),
            concepts: profile.concepts,
            conceptAudits,
            timeline: profile.timeline || []
        };
    }

    static _pct(level) {
        if (!level || !level.attempts) return 0;
        return Math.round((level.correct / level.attempts) * 100);
    }

    /**
     * Closed-loop Class Telemetry for Teachers:
     * Identifies concepts where >= 50% of students struggle
     */
    static getClassAnalyticsSummary() {
        const profiles = readProfiles();
        const allStudents = Object.values(profiles);
        if (allStudents.length === 0) {
            return { totalStudents: 0, strugglingConcepts: [], classMasteryHeatmap: [] };
        }

        const conceptStats = {};

        allStudents.forEach(st => {
            Object.values(st.concepts || {}).forEach(c => {
                if (!conceptStats[c.concept]) {
                    conceptStats[c.concept] = { concept: c.concept, totalStudents: 0, strugglingCount: 0, scores: [] };
                }
                conceptStats[c.concept].totalStudents += 1;
                conceptStats[c.concept].scores.push(c.masteryScore);
                if (c.masteryScore < 60 || c.status === KNOWLEDGE_STATUS.PREREQUISITE_GAP || c.status === KNOWLEDGE_STATUS.REQUIRES_REVIEW) {
                    conceptStats[c.concept].strugglingCount += 1;
                }
            });
        });

        const strugglingConcepts = [];
        const classMasteryHeatmap = [];

        Object.values(conceptStats).forEach(stat => {
            const avg = Math.round(stat.scores.reduce((a, b) => a + b, 0) / stat.scores.length);
            const struggleRate = Math.round((stat.strugglingCount / stat.totalStudents) * 100);

            classMasteryHeatmap.push({
                concept: stat.concept,
                averageMastery: avg,
                struggleRate,
                studentsCount: stat.totalStudents
            });

            if (struggleRate >= 45) {
                strugglingConcepts.push({
                    concept: stat.concept,
                    struggleRate: `${struggleRate}% of class`,
                    recommendation: `High cognitive difficulty detected. Consider re-teaching ${stat.concept} using concrete trace tables and physical analogies.`
                });
            }
        });

        return {
            totalStudents: allStudents.length,
            strugglingConcepts,
            classMasteryHeatmap: classMasteryHeatmap.sort((a, b) => a.averageMastery - b.averageMastery)
        };
    }
}

ensureDir();
module.exports = StudentIntelligenceEngine;

