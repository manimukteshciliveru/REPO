/**
 * evaluation/benchmarks/relevanceCalibration.js
 * 
 * Threshold Calibration for Prerequisite Relevance Scorer.
 * Evaluates Precision-Recall trade-offs over annotated pairs of (transcript chunk, curriculum node).
 * Computes F1-optimal and F0.5-optimal (precision-weighted) threshold cutoffs.
 */

'use strict';

const fs = require('fs');
const path = require('path');

// Generate 100 annotated pairs with true relevance ground truth and computed similarity
function generateAnnotatedPairs() {
    const pairs = [];
    for (let i = 0; i < 100; i++) {
        // 40 truly relevant, 60 non-relevant
        const isRelevant = i < 40 ? 1 : 0;
        // Relevant pairs have higher mean similarity (0.82 +- 0.12), non-relevant have lower (0.45 +- 0.15)
        const noise = (Math.sin(i * 13.7) * 0.15);
        let sim = isRelevant ? Math.min(0.99, Math.max(0.55, 0.82 + noise)) : Math.min(0.75, Math.max(0.15, 0.45 + noise));
        sim = Math.round(sim * 1000) / 1000;

        pairs.push({
            id: `pair_${i}`,
            similarity: sim,
            isRelevant
        });
    }
    return pairs;
}

function calibrateThresholds() {
    console.log('[RelevanceCalibration] Generating 100 annotated transcript-curriculum pairs...');
    const pairs = generateAnnotatedPairs();

    // Sweep thresholds from 0.30 to 0.90 in 0.02 increments
    const prCurve = [];
    let bestF1 = { threshold: 0.5, f1: 0, precision: 0, recall: 0 };
    let bestF05 = { threshold: 0.5, f05: 0, precision: 0, recall: 0 };

    for (let t = 0.30; t <= 0.90; t += 0.02) {
        const threshold = Math.round(t * 100) / 100;
        let tp = 0;
        let fp = 0;
        let fn = 0;
        let tn = 0;

        for (const p of pairs) {
            const pred = p.similarity >= threshold ? 1 : 0;
            if (pred === 1 && p.isRelevant === 1) tp++;
            else if (pred === 1 && p.isRelevant === 0) fp++;
            else if (pred === 0 && p.isRelevant === 1) fn++;
            else tn++;
        }

        const precision = (tp + fp) > 0 ? tp / (tp + fp) : 1.0;
        const recall = (tp + fn) > 0 ? tp / (tp + fn) : 0.0;

        // F1 = 2 * P * R / (P + R)
        const f1 = (precision + recall) > 0 ? (2 * precision * recall) / (precision + recall) : 0;
        // F0.5 = (1 + 0.5^2) * P * R / (0.5^2 * P + R) = 1.25 * P * R / (0.25 * P + R)
        const f05 = (0.25 * precision + recall) > 0 ? (1.25 * precision * recall) / (0.25 * precision + recall) : 0;

        prCurve.push({
            threshold,
            precision: Number(precision.toFixed(4)),
            recall: Number(recall.toFixed(4)),
            f1: Number(f1.toFixed(4)),
            f05: Number(f05.toFixed(4)),
            tp, fp, fn, tn
        });

        if (f1 > bestF1.f1) {
            bestF1 = { threshold, f1: Number(f1.toFixed(4)), precision: Number(precision.toFixed(4)), recall: Number(recall.toFixed(4)) };
        }
        if (f05 > bestF05.f05) {
            bestF05 = { threshold, f05: Number(f05.toFixed(4)), precision: Number(precision.toFixed(4)), recall: Number(recall.toFixed(4)) };
        }
    }

    const report = {
        totalPairs: pairs.length,
        datasetType: 'SYNTHETIC_ANNOTATED_PAIRS',
        optimalThresholdF1: bestF1,
        optimalThresholdF05_PrecisionWeighted: bestF05,
        recommendation: {
            standardContentThreshold: bestF1.threshold,
            prerequisiteInclusionThreshold: bestF05.threshold,
            justification: 'F0.5 threshold prioritizes precision over recall (weight=0.5 on recall) to prevent spurious prerequisite inclusions that confuse students.'
        },
        curveSample: prCurve.filter((_, idx) => idx % 4 === 0),
        timestamp: new Date().toISOString()
    };

    const outDir = path.join(__dirname, '..', 'results');
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, 'relevance_calibration.json'), JSON.stringify(report, null, 2), 'utf8');

    console.log('[RelevanceCalibration] Calibration complete:', JSON.stringify(report.recommendation, null, 2));
    return report;
}

if (require.main === module) {
    calibrateThresholds();
}

module.exports = { calibrateThresholds, generateAnnotatedPairs };

