/**
 * server/test/unit/seededLedgerMcq.test.js
 *
 * Seeded-ledger integration test for Enforced 80/20 Context Hierarchy (Task 1.5):
 * Asserts that when a class ledger has recorded 'Inheritance' and 'Classes',
 * the generated prerequisite-aware MCQs resolve to those real prerequisites,
 * never the generic fallback string 'Core Foundations'.
 */

'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');
const TeacherDepthEngine = require('../../services/teacherDepthEngine');

describe('Enforced 80/20 Context Hierarchy & Seeded-Ledger Tests', () => {

    const teacherId = 'T_SEEDED_001';
    const className = 'CS201_OOP';
    const ledgerKey = `${teacherId}_${className}`;
    const ledgerFile = path.join(__dirname, '..', '..', 'storage', 'teacher_depth', 'class_ledger.json');

    // Seed historical lectures into class ledger
    test('1. Setup seeded class ledger with prior Unit 3 Inheritance & Classes', async () => {
        let allLedgers = {};
        try {
            if (fs.existsSync(ledgerFile)) {
                allLedgers = JSON.parse(fs.readFileSync(ledgerFile, 'utf8') || '{}');
            }
        } catch (_) {}

        allLedgers[ledgerKey] = {
            teacherId,
            className,
            lectureHistory: [
                {
                    sessionId: 'sess_unit3_oop',
                    unit: 'Unit 3',
                    topic: 'Object-Oriented Programming & Inheritance',
                    conceptsCovered: [
                        { concept: 'Classes', depth_level: 4, level_name: 'Demonstrated' },
                        { concept: 'Inheritance', depth_level: 5, level_name: 'Applied' },
                        { concept: 'Method Overriding', depth_level: 3, level_name: 'Explained' }
                    ],
                    date: '2026-10-20T10:00:00Z'
                },
                {
                    sessionId: 'sess_unit2_funcs',
                    unit: 'Unit 2',
                    topic: 'Functions & Scoping',
                    conceptsCovered: [
                        { concept: 'Functions', depth_level: 4 },
                        { concept: 'Stack Frames', depth_level: 3 }
                    ],
                    date: '2026-10-15T10:00:00Z'
                }
            ]
        };

        fs.writeFileSync(ledgerFile, JSON.stringify(allLedgers, null, 2), 'utf8');
        const retrieved = await TeacherDepthEngine.getClassLedger(teacherId, className);
        assert.ok(retrieved, 'Ledger should be retrieved');
        assert.strictEqual(retrieved.lectureHistory.length, 2);
    });

    test('2. 80/20 Deterministic Bucketing: count=5 yields 4 primary and 1 prerequisite question', async () => {
        const questions = await TeacherDepthEngine.generatePrerequisiteAwareMCQs({
            teacherId,
            className,
            currentUnit: 'Unit 4',
            currentTopic: 'Polymorphism',
            count: 5,
            difficulty: 'Medium'
        });

        assert.strictEqual(questions.length, 5);
        assert.ok(questions.compliance, 'Must return compliance metadata');
        assert.strictEqual(questions.compliance.primaryCount, 4);
        assert.strictEqual(questions.compliance.prerequisiteCount, 1);
        assert.strictEqual(questions.compliance.ratio, '4/1');
    });

    test('3. Prerequisite question anchors in historical "Inheritance" or "Classes", NOT generic "Core Foundations"', async () => {
        const questions = await TeacherDepthEngine.generatePrerequisiteAwareMCQs({
            teacherId,
            className,
            currentUnit: 'Unit 4',
            currentTopic: 'Polymorphism',
            count: 5,
            difficulty: 'Medium'
        });

        const prereqQuestions = questions.filter(q => q.bucket === 'prerequisite_integrated');
        assert.ok(prereqQuestions.length >= 1, 'Must have at least one prerequisite question');

        const anchoredPrereqs = prereqQuestions[0].prerequisites || [];
        assert.ok(anchoredPrereqs.length > 0, 'Must have at least one prerequisite listed');

        const topPrereq = anchoredPrereqs[0];
        assert.notStrictEqual(
            topPrereq,
            'Core Foundations',
            'FAIL: Generic fallback fired even though class ledger contained valid prerequisites (Inheritance/Classes)!'
        );

        const isValidAnchor = topPrereq.toLowerCase().includes('inheritance') ||
                              topPrereq.toLowerCase().includes('classes') ||
                              topPrereq.toLowerCase().includes('oop');

        assert.ok(isValidAnchor, `Expected prerequisite anchored in Inheritance or Classes, got: "${topPrereq}"`);
    });

    test('4. Server-side option shuffle and exact single-correct assertion', async () => {
        const questions = await TeacherDepthEngine.generatePrerequisiteAwareMCQs({
            teacherId,
            className,
            currentUnit: 'Unit 4',
            currentTopic: 'Polymorphism',
            count: 5
        });

        questions.forEach((q, idx) => {
            assert.ok(Array.isArray(q.options) && q.options.length >= 2, `Q${idx + 1} must have options array`);
            assert.ok(typeof q.correctAnswer === 'string' && q.correctAnswer.length > 0, `Q${idx + 1} must have correctAnswer`);

            // Verify exact single match
            const matches = q.options.filter(o => o === q.correctAnswer).length;
            assert.strictEqual(matches, 1, `Q${idx + 1} must have exactly one option matching correctAnswer`);
        });
    });
});

