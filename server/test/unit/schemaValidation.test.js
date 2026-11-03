/**
 * server/test/unit/schemaValidation.test.js
 *
 * Unit tests for Zod Schemas and Validation Recovery (Task 1.4)
 */

'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const {
    CurriculumSchema,
    ReExplanationSchema,
    DoubtResolutionSchema,
    Evaluation7DimensionsSchema,
    McqArraySchema,
    DepthClassificationArraySchema,
    validateWithSchemaOrRepair,
    getValidationMetrics
} = require('../../services/validation/schemas');

describe('Schema Validation & Recovery Tests', () => {

    test('1. CurriculumSchema validates full 10-stage curriculum', () => {
        const validCurriculum = {
            topic: 'Binary Search',
            stages: [
                { id: 'fundamentals', stageNumber: 1, title: 'Syntax' },
                { id: 'intuition', stageNumber: 2, title: 'Traces' },
                { id: 'analogy', stageNumber: 3, title: 'Phonebook Analogy' },
                { id: 'visual', stageNumber: 4, title: 'Flow' },
                { id: 'examples', stageNumber: 5, title: '5 Problems' },
                { id: 'complexity', stageNumber: 6, title: 'O(log N)' },
                { id: 'code', stageNumber: 7, title: 'Polyglot' },
                { id: 'mistakes', stageNumber: 8, title: 'Gotchas' },
                { id: 'practice', stageNumber: 9, title: 'MCQs' },
                { id: 'summary', stageNumber: 10, title: 'Cheat Sheet' }
            ]
        };

        const parsed = CurriculumSchema.safeParse(validCurriculum);
        assert.strictEqual(parsed.success, true);
    });

    test('2. CurriculumSchema rejects empty or truncated curriculum (< 8 stages)', () => {
        const truncated = {
            topic: 'Binary Search',
            stages: [
                { id: 'fundamentals', title: 'Syntax' }
            ]
        };
        const parsed = CurriculumSchema.safeParse(truncated);
        assert.strictEqual(parsed.success, false);
    });

    test('3. Evaluation7DimensionsSchema validates all 7 dimensions', () => {
        const validEval = {
            content_coverage: { score: 85, observation: 'Good', evidence: 'Quote' },
            concept_clarity: { score: 90, observation: 'Clear', evidence: 'Quote' },
            structure: { score: 80, observation: 'Organized', evidence: 'Quote' },
            depth: { score: 82, observation: 'Deep', evidence: 'Quote' },
            student_orientation: { score: 78, observation: 'Friendly', evidence: 'Quote' },
            question_quality: { score: 75, observation: 'Probing', evidence: 'Quote' },
            delivery: { score: 88, observation: 'Paced', evidence: 'Quote' }
        };

        const parsed = Evaluation7DimensionsSchema.safeParse(validEval);
        assert.strictEqual(parsed.success, true);
    });

    test('4. McqArraySchema validates questions with options and single correctAnswer', () => {
        const validMcqs = [
            {
                id: 1,
                question: 'What is the time complexity of binary search?',
                options: ['O(1)', 'O(log N)', 'O(N)', 'O(N^2)'],
                correctAnswer: 'O(log N)',
                explanation: 'Halves the search space each step.',
                difficulty: 'Easy',
                cognitive_level: 'Remember'
            }
        ];

        const parsed = McqArraySchema.safeParse(validMcqs);
        assert.strictEqual(parsed.success, true);
    });

    test('5. validateWithSchemaOrRepair: direct parse path', async () => {
        const rawJson = JSON.stringify({
            title: 'Feynman Analogy',
            explanation: 'Imagine looking up a name in a dictionary by opening in the middle.',
            voiceNarration: 'Think of opening a dictionary.',
            takeaway: 'Half search space eliminated.'
        });

        const res = await validateWithSchemaOrRepair(ReExplanationSchema, rawJson);
        assert.strictEqual(res.success, true);
        assert.strictEqual(res.path, 'direct_zod');
    });

    test('6. validateWithSchemaOrRepair: repair retry path when initial parse fails', async () => {
        const badRaw = '{"title": "Broken Json'; // invalid json

        const repairCallback = async (errors) => {
            return JSON.stringify({
                title: 'Repaired Analogy',
                explanation: 'A complete repaired explanation text with sufficient character length.',
                voiceNarration: 'Voice text',
                takeaway: 'Rule'
            });
        };

        const res = await validateWithSchemaOrRepair(ReExplanationSchema, badRaw, repairCallback);
        assert.strictEqual(res.success, true);
        assert.strictEqual(res.path, 'repair_retry');
    });

    test('7. Validation metrics are tracked', () => {
        const metrics = getValidationMetrics();
        assert.ok(metrics.totalValidations > 0);
        assert.ok(metrics.directZodSuccess > 0);
    });
});

