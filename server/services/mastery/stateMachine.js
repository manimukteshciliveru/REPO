/**
 * server/services/mastery/stateMachine.js
 *
 * Deterministic 9-State Knowledge Lifecycle State Machine.
 * Precedence Rule: First Match Wins in exact order 1 through 9.
 *
 * States:
 *  1. NOT_STARTED      : n == 0
 *  2. INTRODUCED       : n == 1
 *  3. PRACTICING       : active remediation flag is true
 *  4. PREREQUISITE_GAP : n >= 3 && confirmedMisconceptions >= 1 && score < 60
 *  5. REQUIRES_REVIEW  : n >= 5 && historicalAccuracy >= 70 && recentAccuracy < 45
 *  6. MASTERED         : score >= 85 && n >= 5 && distinctSources >= 2
 *  7. PROFICIENT       : score >= 70
 *  8. DEVELOPING       : score >= 55
 *  9. LEARNING         : otherwise
 */

'use strict';

const KNOWLEDGE_STATES = Object.freeze({
    NOT_STARTED: 'NOT_STARTED',
    INTRODUCED: 'INTRODUCED',
    PRACTICING: 'PRACTICING',
    PREREQUISITE_GAP: 'PREREQUISITE_GAP',
    REQUIRES_REVIEW: 'REQUIRES_REVIEW',
    MASTERED: 'MASTERED',
    PROFICIENT: 'PROFICIENT',
    DEVELOPING: 'DEVELOPING',
    LEARNING: 'LEARNING'
});

/**
 * Determines the precise, unambiguous knowledge state for a concept.
 *
 * @param {Object} params
 * @param {number} params.n - Total attempts / learning events
 * @param {number} params.score - Composite mastery score [0-100]
 * @param {boolean} [params.activeRemediation=false] - Whether student is in active remedial practice
 * @param {number} [params.confirmedMisconceptions=0] - Number of confirmed persistent misconceptions
 * @param {number} [params.historicalAccuracy=0] - Lifetime accuracy [0-100]
 * @param {number} [params.recentAccuracy=0] - Accuracy over last <= 5 window [0-100]
 * @param {number} [params.distinctSources=1] - Number of distinct active evidence sources
 * @param {boolean} [params.studentPrerequisiteGap=false] - Student-specific evidence of missing prerequisites
 * @param {boolean} [params.teacherCoverageGap=false] - Curriculum ledger gap (concept not taught by teacher)
 * @returns {Object} { state, reason, studentPrerequisiteGap, teacherCoverageGap }
 */
function deriveKnowledgeState({
    n = 0,
    score = 50,
    activeRemediation = false,
    confirmedMisconceptions = 0,
    historicalAccuracy = 0,
    recentAccuracy = 0,
    distinctSources = 1,
    studentPrerequisiteGap = false,
    teacherCoverageGap = false
} = {}) {
    // 1. NOT_STARTED: n == 0
    if (n === 0) {
        return {
            state: KNOWLEDGE_STATES.NOT_STARTED,
            reason: 'Zero learning events recorded.',
            studentPrerequisiteGap,
            teacherCoverageGap
        };
    }

    // 2. INTRODUCED: n == 1
    if (n === 1) {
        return {
            state: KNOWLEDGE_STATES.INTRODUCED,
            reason: 'Single learning event recorded. Initial baseline.',
            studentPrerequisiteGap,
            teacherCoverageGap
        };
    }

    // 3. PRACTICING: active remediation flag
    if (Boolean(activeRemediation)) {
        return {
            state: KNOWLEDGE_STATES.PRACTICING,
            reason: 'Student is actively undergoing targeted remediation exercises.',
            studentPrerequisiteGap,
            teacherCoverageGap
        };
    }

    // 4. PREREQUISITE_GAP: n >= 3 && confirmedMisconceptions >= 1 && score < 60
    if (n >= 3 && (confirmedMisconceptions >= 1 || studentPrerequisiteGap) && score < 60) {
        return {
            state: KNOWLEDGE_STATES.PREREQUISITE_GAP,
            reason: `Prerequisite gap identified: ${confirmedMisconceptions} misconception(s) detected with score ${score} < 60.`,
            studentPrerequisiteGap: true,
            teacherCoverageGap
        };
    }

    // 5. REQUIRES_REVIEW: n >= 5 && historicalAccuracy >= 70 && recentAccuracy < 45
    if (n >= 5 && historicalAccuracy >= 70 && recentAccuracy < 45) {
        return {
            state: KNOWLEDGE_STATES.REQUIRES_REVIEW,
            reason: `Cognitive decay detected: Historical accuracy ${historicalAccuracy}% >= 70%, but recent window ${recentAccuracy}% < 45%.`,
            studentPrerequisiteGap,
            teacherCoverageGap
        };
    }

    // 6. MASTERED: score >= 85 && n >= 5 && distinctSources >= 2
    if (score >= 85 && n >= 5 && distinctSources >= 2) {
        return {
            state: KNOWLEDGE_STATES.MASTERED,
            reason: `High cross-modality mastery: Score ${score}% >= 85% validated across ${distinctSources} distinct learning sources.`,
            studentPrerequisiteGap,
            teacherCoverageGap
        };
    }

    // 7. PROFICIENT: score >= 70
    if (score >= 70) {
        return {
            state: KNOWLEDGE_STATES.PROFICIENT,
            reason: `Proficient understanding: Score ${score}% >= 70%.`,
            studentPrerequisiteGap,
            teacherCoverageGap
        };
    }

    // 8. DEVELOPING: score >= 55
    if (score >= 55) {
        return {
            state: KNOWLEDGE_STATES.DEVELOPING,
            reason: `Developing competence: Score ${score}% >= 55%.`,
            studentPrerequisiteGap,
            teacherCoverageGap
        };
    }

    // 9. LEARNING: otherwise
    return {
        state: KNOWLEDGE_STATES.LEARNING,
        reason: `Active learning phase: Score ${score}%, attempts ${n}.`,
        studentPrerequisiteGap,
        teacherCoverageGap
    };
}

module.exports = {
    KNOWLEDGE_STATES,
    deriveKnowledgeState,
    evaluateKnowledgeState: deriveKnowledgeState
};

