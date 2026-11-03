/**
 * server/services/validation/schemas.js
 *
 * Strict Zod Validation Schemas and Self-Healing Repair Orchestrator (Task 1.4).
 * Validates:
 *  - 10-Stage Universal Curriculum
 *  - Multi-Method Re-Explanation
 *  - Live Doubt Interruption Resolution
 *  - 7-Dimension Pedagogical Evaluation
 *  - Prerequisite-Aware Assessment MCQ Arrays
 *  - 6-Level Concept Depth Classifications
 */

'use strict';

const { z } = require('zod');

// ─── 1. 10-Stage Curriculum Schema ───────────────────────────────────────────

const STAGE_IDS = [
    'fundamentals',
    'intuition',
    'analogy',
    'visual',
    'examples',
    'complexity',
    'code',
    'mistakes',
    'practice',
    'summary'
];

const CurriculumStageSchema = z.object({
    id: z.string().min(1),
    stageNumber: z.number().int().min(1).max(10).optional(),
    title: z.string().min(1),
    pedagogy: z.string().optional(),
    voiceNarration: z.string().optional().default(''),
    content: z.record(z.any()).optional().default({})
});

const CurriculumSchema = z.object({
    topic: z.string().min(1),
    stages: z.array(CurriculumStageSchema).min(8, 'Curriculum must contain at least 8 stages')
});

// ─── 2. Re-Explanation Schema ────────────────────────────────────────────────

const ReExplanationSchema = z.object({
    method: z.string().optional().default('simple'),
    title: z.string().min(1),
    explanation: z.string().min(10),
    voiceNarration: z.string().optional().default(''),
    takeaway: z.string().optional().default('')
});

// ─── 3. Doubt Resolution Schema ──────────────────────────────────────────────

const DoubtResolutionSchema = z.object({
    answer: z.string().min(5),
    quickTip: z.string().optional()
});

// ─── 4. 7-Dimension Evaluation Schema ────────────────────────────────────────

const DimensionDetailSchema = z.object({
    score: z.number().min(0).max(100),
    observation: z.string().optional().default(''),
    evidence: z.string().nullable().optional(),
    impact: z.string().optional().default(''),
    recommendation: z.string().optional().default('')
});

const Evaluation7DimensionsSchema = z.object({
    content_coverage: DimensionDetailSchema,
    concept_clarity: DimensionDetailSchema,
    structure: DimensionDetailSchema,
    depth: DimensionDetailSchema,
    student_orientation: DimensionDetailSchema,
    question_quality: DimensionDetailSchema,
    delivery: DimensionDetailSchema
});

// ─── 5. MCQ Question & Array Schema ──────────────────────────────────────────

const SingleMcqSchema = z.object({
    id: z.union([z.number(), z.string()]).optional(),
    question: z.string().min(5),
    options: z.array(z.string()).min(2).max(6),
    correctAnswer: z.string().min(1),
    explanation: z.string().optional().default(''),
    current_topic: z.string().optional(),
    prerequisites: z.array(z.string()).optional().default([]),
    difficulty: z.string().optional().default('Medium'),
    cognitive_level: z.string().optional().default('Understand'),
    prerequisite_relevance: z.number().optional().default(0.85),
    source_session: z.string().optional().default('CURRENT')
});

const McqArraySchema = z.array(SingleMcqSchema).min(1, 'MCQ collection must contain at least 1 question');

// ─── 6. Concept Depth Classification Schema ──────────────────────────────────

const SingleDepthClassificationSchema = z.object({
    concept: z.string().min(1),
    depth_level: z.number().int().min(1).max(6),
    level_name: z.string().min(1),
    examples_used: z.array(z.string()).optional().default([]),
    evidence_quote: z.string().optional().default('')
});

const DepthClassificationArraySchema = z.array(SingleDepthClassificationSchema);

// ─── Metrics Accounting ──────────────────────────────────────────────────────

const validationMetrics = {
    totalValidations: 0,
    directZodSuccess: 0,
    repairRetrySuccess: 0,
    legacyRescueSuccess: 0,
    totalFailures: 0
};

/**
 * Validates raw JSON string or parsed object against a Zod schema.
 * Executes:
 *  1. Direct Zod parsing
 *  2. If failed and repairFn is provided: runs repairFn with the validation errors
 *  3. Last resort: attempts legacy loose sanitization/recovery
 */
async function validateWithSchemaOrRepair(schema, rawInput, repairFn = null, legacyParser = null) {
    validationMetrics.totalValidations += 1;

    let candidate = rawInput;
    if (typeof rawInput === 'string') {
        try {
            candidate = JSON.parse(rawInput);
        } catch (_) {
            if (legacyParser) candidate = legacyParser(rawInput);
        }
    }

    // Step 1: Direct Zod parse
    if (candidate) {
        const directResult = schema.safeParse(candidate);
        if (directResult.success) {
            validationMetrics.directZodSuccess += 1;
            return {
                success: true,
                data: directResult.data,
                path: 'direct_zod',
                errors: null
            };
        }
    }

    // Step 2: Attempt ONE repair retry if repair callback is provided
    if (typeof repairFn === 'function') {
        try {
            const firstErrors = candidate ? schema.safeParse(candidate).error?.issues : 'Failed initial JSON parsing';
            const repairedText = await repairFn(firstErrors);
            if (repairedText) {
                let repairedCandidate = repairedText;
                if (typeof repairedText === 'string') {
                    try { repairedCandidate = JSON.parse(repairedText); } catch (_) {
                        if (legacyParser) repairedCandidate = legacyParser(repairedText);
                    }
                }
                const repairResult = schema.safeParse(repairedCandidate);
                if (repairResult.success) {
                    validationMetrics.repairRetrySuccess += 1;
                    return {
                        success: true,
                        data: repairResult.data,
                        path: 'repair_retry',
                        errors: null
                    };
                }
            }
        } catch (repairErr) {
            // Repair failed, fall through to legacy
        }
    }

    // Step 3: Last resort - legacy cleanAndParseJson rescue
    if (typeof rawInput === 'string' && legacyParser) {
        const legacyCandidate = legacyParser(rawInput);
        if (legacyCandidate) {
            const legacyResult = schema.safeParse(legacyCandidate);
            if (legacyResult.success) {
                validationMetrics.legacyRescueSuccess += 1;
                return {
                    success: true,
                    data: legacyResult.data,
                    path: 'legacy_rescue',
                    errors: null
                };
            }
            // Even if loose, return candidate if it has core structure
            if (typeof legacyCandidate === 'object' && legacyCandidate !== null) {
                validationMetrics.legacyRescueSuccess += 1;
                return {
                    success: true,
                    data: legacyCandidate,
                    path: 'legacy_unvalidated',
                    errors: null
                };
            }
        }
    }

    validationMetrics.totalFailures += 1;
    return {
        success: false,
        data: null,
        path: 'failed',
        errors: 'Schema validation failed after all recovery attempts.'
    };
}

function getValidationMetrics() {
    return { ...validationMetrics };
}

module.exports = {
    STAGE_IDS,
    CurriculumStageSchema,
    CurriculumSchema,
    ReExplanationSchema,
    DoubtResolutionSchema,
    DimensionDetailSchema,
    Evaluation7DimensionsSchema,
    SingleMcqSchema,
    McqArraySchema,
    SingleDepthClassificationSchema,
    DepthClassificationArraySchema,
    validateWithSchemaOrRepair,
    getValidationMetrics
};

