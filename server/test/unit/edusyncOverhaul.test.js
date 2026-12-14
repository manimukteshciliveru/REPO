/**
 * server/test/unit/edusyncOverhaul.test.js
 *
 * Verification Suite for EduSync v3 Overhaul:
 *  - Domain Classification (Heart/Anatomy Diagram+Notes vs Coding Snippets vs Visual CS Trees)
 *  - Material Extraction, Multi-Unit Study Plan Builder, and Temp File Cleanup
 *  - Duplicate Route Shadow Fixes (/profile & /profile/preference with 'examples')
 *  - Barge-In Interruption Doubt Resolver (Markdown + Spoken TTS answer)
 *  - Variant-Isolated Curriculum Caching (questionCount/language/level separation)
 */

'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const os = require('os');
const express = require('express');
const request = require('supertest');

const { classifyDomainProfile } = require('../../services/edusyncDomainProfile');
const EduSyncCurriculumTemplates = require('../../services/edusyncCurriculumTemplates');
const { extractStudentMaterials, buildStructuredStudyPlan } = require('../../services/edusyncMaterialExtractor');
const EduSyncEngine = require('../../services/edusyncEngine');
const EduSyncStorage = require('../../services/edusyncStorage');
const LlmGateway = require('../../services/llm/gateway');
const edusyncRoutes = require('../../routes/edusync');

describe('EduSync v3 Overhaul Verification Suite', () => {

    test('1. Domain Classifier: Heart/Biology hides code & enables diagrams; Coding hides diagrams; Trees enable both', () => {
        const heart = classifyDomainProfile('Human Heart circulation');
        assert.strictEqual(heart.category, 'anatomy_biology');
        assert.strictEqual(heart.includeCode, false);
        assert.strictEqual(heart.includeDiagram, true);

        const recursion = classifyDomainProfile('Recursion');
        assert.strictEqual(recursion.category, 'pure_coding');
        assert.strictEqual(recursion.includeCode, true);
        assert.strictEqual(recursion.includeDiagram, false);

        const trees = classifyDomainProfile('Binary Search Trees');
        assert.strictEqual(trees.category, 'visual_cs_architecture');
        assert.strictEqual(trees.includeCode, true);
        assert.strictEqual(trees.includeDiagram, true);

        const explicitDiagram = classifyDomainProfile('Recursion with diagram');
        assert.strictEqual(explicitDiagram.includeCode, true);
        assert.strictEqual(explicitDiagram.includeDiagram, true);
    });

    test('2. Curriculum Templates adapt stage structure per domain without CS leakage', () => {
        const heartCur = EduSyncCurriculumTemplates.getCurriculum('Human Heart');
        const heartStageIds = heartCur.stages.map(s => s.id);
        assert.ok(heartStageIds.includes('visual'), 'Heart must include labeled diagram stage');
        assert.ok(heartStageIds.includes('practice'), 'Heart must end with checkup questions');
        assert.ok(!heartStageIds.includes('code'), 'Heart must NOT contain programming code stage');
        assert.ok(!heartStageIds.includes('complexity'), 'Heart must NOT contain Big-O stage');
        const visualStage = heartCur.stages.find(s => s.id === 'visual');
        assert.ok(Array.isArray(visualStage.content.diagramLabels) && visualStage.content.diagramLabels.length >= 4);
        assert.ok(Array.isArray(visualStage.content.notePoints) && visualStage.content.notePoints.length >= 1);

        const recCur = EduSyncCurriculumTemplates.getCurriculum('Recursion');
        const recIds = recCur.stages.map(s => s.id);
        assert.ok(recIds.includes('code'), 'Recursion must include code snippets');
        assert.ok(!recIds.includes('visual'), 'Pure coding omits diagram unless explicitly requested');

        const treeCur = EduSyncCurriculumTemplates.getCurriculum('Binary Trees');
        const treeIds = treeCur.stages.map(s => s.id);
        assert.ok(treeIds.includes('visual'), 'Trees include diagram');
        assert.ok(treeIds.includes('code'), 'Trees include code');
    });

    test('3. Material Extractor parses text & files into structured study plan and cleans temp files', async () => {
        const tmpFile = path.join(os.tmpdir(), `edusync_test_${Date.now()}.txt`);
        const sampleSyllabus = [
            'Unit 1: Chambers of the Human Heart',
            'The right atrium and right ventricle drive pulmonary circulation through the lungs.',
            'Unit 2: Cardiac Valves and Electrical Conduction',
            'Tricuspid and bicuspid valves ensure one-way flow while the SA node acts as pacemaker.'
        ].join('\n');
        await fs.promises.writeFile(tmpFile, sampleSyllabus, 'utf8');

        const res = await extractStudentMaterials({
            rawText: '',
            files: [{ path: tmpFile, originalname: 'cardiac_notes.txt', mimetype: 'text/plain' }]
        });

        assert.ok(res.materialId.startsWith('mat_'));
        assert.ok(res.combinedText.includes('Tricuspid'));
        assert.ok(res.studyPlan && Array.isArray(res.studyPlan.units) && res.studyPlan.units.length >= 2);
        assert.strictEqual(res.domainProfile.includeCode, false);

        // Verify temporary file was deleted
        let stillExists = true;
        try { await fs.promises.access(tmpFile); } catch (_) { stillExists = false; }
        assert.strictEqual(stillExists, false, 'Temporary uploaded file must be cleaned up automatically');
    });

    test('4. Variant cache keys isolate questionCount variants cleanly', async () => {
        await EduSyncStorage.ready();
        EduSyncEngine.clearMemCurriculumCache();

        const res3 = await EduSyncEngine.generateCurriculum('Human Heart', {}, 'deep_teaching', {
            questionCount: 3,
            language: 'en',
            level: 'beginner'
        });
        const res5 = await EduSyncEngine.generateCurriculum('Human Heart', {}, 'deep_teaching', {
            questionCount: 5,
            language: 'en',
            level: 'beginner'
        });

        const q3 = res3.curriculum.stages.find(s => s.id === 'practice')?.content?.questions || [];
        const q5 = res5.curriculum.stages.find(s => s.id === 'practice')?.content?.questions || [];
        assert.strictEqual(q3.length, 3);
        assert.strictEqual(q5.length, 5);
    });

    test('5. Routes: /profile studyPlan, /profile/preference examples, /learn (live_teacher isolated) + barge-in /doubt', async () => {
        const origExecute = LlmGateway.executePrompt;
        LlmGateway.executePrompt = async ({ jsonMode, systemPrompt }) => {
            if (jsonMode && /Classify this student learning query/i.test(systemPrompt || '')) {
                return {
                    tier: 'test:mock',
                    usage: { promptTokens: 40, completionTokens: 60, totalTokens: 100 },
                    text: JSON.stringify({
                        domain: 'Biology & Anatomy',
                        subject: 'Human Physiology',
                        topic: 'Human Heart',
                        specificConcept: 'Four-chambered cardiac circulation',
                        intent: 'conceptual_understanding',
                        explanationLevel: 'beginner',
                        teachingApproach: ['labeled_diagram', 'step_by_step_flow'],
                        visualStrategy: { needed: true, type: 'mermaid', rationale: 'Blood pathway schematic' },
                        includeCode: false,
                        includeMath: false,
                        needsRetrieval: false,
                        searchQueries: ['Human Heart chambers']
                    })
                };
            }
            if (jsonMode) {
                return {
                    tier: 'test:mock',
                    usage: { promptTokens: 100, completionTokens: 200, totalTokens: 300 },
                    text: JSON.stringify({
                        topic: 'Human Heart',
                        stages: [
                            {
                                id: 'intuition',
                                title: 'Core Pump Purpose',
                                pedagogy: 'Biology',
                                voiceNarration: 'The human heart works as a dual pump sending blood to the lungs and body.',
                                content: {
                                    overview: 'Four muscular chambers keep oxygenated and deoxygenated blood separated.',
                                    keyPoints: ['Right side pumps pulmonary blood', 'Left side has thicker muscular wall']
                                }
                            },
                            {
                                id: 'visual',
                                title: 'Pathway Diagram',
                                pedagogy: 'Anatomy Schematic',
                                voiceNarration: 'Follow blood from right atrium to right ventricle, lungs, left atrium, and left ventricle.',
                                content: {
                                    overview: 'Sequential circulation diagram.',
                                    mermaidCode: 'flowchart LR\nRA[Right Atrium] --> RV[Right Ventricle] --> Lungs --> LA[Left Atrium] --> LV[Left Ventricle]',
                                    diagramLabels: [{ label: 'Left Ventricle', role: 'Pumps blood to the body via aorta' }]
                                }
                            }
                        ]
                    })
                };
            }
            return {
                tier: 'test:mock',
                usage: { promptTokens: 50, completionTokens: 80, totalTokens: 130 },
                text: 'The left ventricle wall is roughly three times thicker because it must pump blood across the entire systemic circulation rather than only to the nearby lungs.'
            };
        };

        try {
            const app = express();
            app.use(express.json());
            app.use('/api/edusync', edusyncRoutes);

            const prefRes = await request(app)
                .post('/api/edusync/profile/preference')
                .send({ preferredMethod: 'examples' });
            assert.strictEqual(prefRes.status, 200);
            assert.strictEqual(prefRes.body.success, true);

            const profRes = await request(app).get('/api/edusync/profile');
            assert.strictEqual(profRes.status, 200);
            assert.ok(profRes.body.studyPlan);
            assert.ok(Array.isArray(profRes.body.recommendations?.studyPlan));
            assert.ok(Array.isArray(profRes.body.recentSessions));

            // Strict mode isolation: live_teacher executes ONLY Live Teacher curriculum without bundling practice MCQs
            const learnRes = await request(app)
                .post('/api/edusync/learn')
                .send({ query: 'Teach me Human Heart', mode: 'live_teacher' });
            assert.strictEqual(learnRes.status, 200);
            assert.strictEqual(learnRes.body.success, true);
            assert.strictEqual(learnRes.body.selectedMode, 'live_teacher');
            assert.strictEqual(learnRes.body.domainProfile.includeCode, false);
            assert.strictEqual(learnRes.body.domainProfile.includeDiagram, true);
            assert.strictEqual(learnRes.body.executionAudit.executedMode, 'live_teacher');
            assert.ok(learnRes.body.executionAudit.skippedModes.includes('chatgpt'));
            assert.ok(learnRes.body.executionAudit.skippedModes.includes('practice'));
            const stageIds = learnRes.body.curriculum.stages.map(s => s.id);
            assert.ok(!stageIds.includes('code'));
            assert.ok(!stageIds.includes('practice'));
            assert.strictEqual(learnRes.body.questions, undefined);

            // Barge-in mid-speech doubt resolution
            const doubtRes = await request(app)
                .post('/api/edusync/doubt')
                .send({
                    sessionId: learnRes.body.sessionId,
                    topic: 'Human Heart',
                    doubt: 'Why is the left ventricle thicker?',
                    mode: 'live_teacher',
                    interrupted: true
                });
            assert.strictEqual(doubtRes.status, 200);
            assert.strictEqual(doubtRes.body.success, true);
            assert.ok(doubtRes.body.answer && doubtRes.body.answer.length > 20);
            assert.ok(doubtRes.body.spokenAnswer && doubtRes.body.spokenAnswer.length > 10);
            assert.strictEqual(doubtRes.body.interrupted, true);
        } finally {
            LlmGateway.executePrompt = origExecute;
        }
    });
});
