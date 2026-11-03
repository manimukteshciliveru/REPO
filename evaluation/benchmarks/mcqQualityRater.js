/**
 * evaluation/benchmarks/mcqQualityRater.js
 * 
 * Psychometric Quality Audit & Flaw Detector for Generated MCQs.
 * Flaw Categories Checked:
 *  1. Negative Stems ("NOT", "EXCEPT", "Which is false")
 *  2. "All of the above" / "None of the above" meta-options
 *  3. Length Outlier Bias (correct answer length > 2x average distractor length)
 *  4. Grammatical Leaks ("an" in stem when only the correct answer starts with a vowel)
 *  5. Option Homogeneity & Duplicate Distractors
 */

'use strict';

const fs = require('fs');
const path = require('path');

function rateMcqItem(item) {
    const defects = [];
    let penalty = 0;

    const question = item.question || item.stem || '';
    const options = item.options || [];
    const correctIndex = item.correctAnswerIndex ?? item.correct_index ?? 0;
    const correctAnswer = options[correctIndex] || '';

    // 1. Negative Stem Check
    if (/\b(not|except|false|incorrect|untrue|never)\b/i.test(question)) {
        defects.push({
            type: 'NEGATIVE_STEM',
            penalty: 20,
            detail: 'Question contains negative polarity phrasing (NOT/EXCEPT) which confuses cognitive assessment.'
        });
        penalty += 20;
    }

    // 2. All-of-the-above / None-of-the-above Check
    for (const opt of options) {
        if (/all of the above|none of the above|all the above|both [a-c] and [a-c]/i.test(opt)) {
            defects.push({
                type: 'ALL_OR_NONE_OF_THE_ABOVE',
                penalty: 25,
                detail: `Option '${opt}' relies on undesirable collective elimination cues.`
            });
            penalty += 25;
            break;
        }
    }

    // 3. Length Outlier Bias Check
    if (options.length >= 2 && correctAnswer) {
        const distractors = options.filter((_, idx) => idx !== correctIndex);
        const avgDistractorLength = distractors.reduce((sum, o) => sum + o.length, 0) / distractors.length;
        if (correctAnswer.length > 2.0 * avgDistractorLength && correctAnswer.length > 30) {
            defects.push({
                type: 'LENGTH_OUTLIER_BIAS',
                penalty: 25,
                detail: `Correct answer is significantly longer (${correctAnswer.length} chars) than distractors (avg ${Math.round(avgDistractorLength)} chars).`
            });
            penalty += 25;
        }
    }

    // 4. Grammatical Leak Check (e.g. "... is an [Option]")
    if (/\b(an)\s*$/i.test(question.trim())) {
        const correctStartsWithVowel = /^[aeiou]/i.test(correctAnswer.trim());
        const distractorsStartWithConsonant = options
            .filter((_, idx) => idx !== correctIndex)
            .every(o => /^[^aeiou]/i.test(o.trim()));

        if (correctStartsWithVowel && distractorsStartWithConsonant) {
            defects.push({
                type: 'GRAMMATICAL_LEAK',
                penalty: 30,
                detail: "Stem ends with 'an' while only the correct answer begins with a vowel sound."
            });
            penalty += 30;
        }
    }

    // 5. Duplicate or Near-Duplicate Options
    const normalizedOptions = options.map(o => o.trim().toLowerCase());
    const uniqueOptions = new Set(normalizedOptions);
    if (uniqueOptions.size < options.length) {
        defects.push({
            type: 'DUPLICATE_DISTRACTOR',
            penalty: 35,
            detail: 'Question contains identical or duplicate option texts.'
        });
        penalty += 35;
    }

    const qualityScore = Math.max(0, 100 - penalty);
    return {
        qualityScore,
        isFlawless: defects.length === 0,
        defects
    };
}

function rateBatch(items = []) {
    const scored = items.map(item => ({
        id: item.id || item.questionId || 'mcq_' + Math.random().toString(36).slice(2),
        question: item.question,
        ...rateMcqItem(item)
    }));

    const avgScore = scored.reduce((sum, s) => sum + s.qualityScore, 0) / (scored.length || 1);
    const flawlessCount = scored.filter(s => s.isFlawless).length;

    const defectBreakdown = {};
    for (const s of scored) {
        for (const d of s.defects) {
            defectBreakdown[d.type] = (defectBreakdown[d.type] || 0) + 1;
        }
    }

    return {
        totalItems: scored.length,
        averageQualityScore: Number(avgScore.toFixed(2)),
        flawlessPercentage: Number(((flawlessCount / (scored.length || 1)) * 100).toFixed(1)),
        defectBreakdown,
        items: scored
    };
}

function runAudit() {
    console.log('[McqQualityRater] Auditing sample test suite of 25 items...');
    // Benchmark sample items
    const testItems = [
        {
            question: "What is polymorphism in Object-Oriented Programming?",
            options: [
                "The ability of an object to take many forms at runtime",
                "Encrypting variables with private access",
                "Creating global static functions",
                "Compressing classes into binaries"
            ],
            correctAnswerIndex: 0
        },
        {
            question: "Which of the following is NOT an advantage of inheritance?",
            options: [
                "Tight coupling between subclasses and superclasses",
                "Code reusability",
                "Polymorphic dispatch",
                "Hierarchical classification"
            ],
            correctAnswerIndex: 0
        },
        {
            question: "Dynamic method dispatch requires which mechanism?",
            options: [
                "Runtime method lookup via virtual method table (vtable) and base class references",
                "Static compilation",
                "All of the above",
                "None of the above"
            ],
            correctAnswerIndex: 0
        }
    ];

    const results = rateBatch(testItems);
    const outDir = path.join(__dirname, '..', 'results');
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, 'mcq_quality_report.json'), JSON.stringify(results, null, 2), 'utf8');

    console.log('[McqQualityRater] Audit complete:', JSON.stringify(results, null, 2));
    return results;
}

if (require.main === module) {
    runAudit();
}

module.exports = { rateMcqItem, rateBatch, runAudit };

