/**
 * evaluation/benchmarks/knowledgeTracing.js
 * 
 * Benchmark Knowledge Tracing Performance:
 * Evaluates mastery score at step t predicting correctness at step t+1.
 * 
 * Computes:
 *  - Area Under the ROC Curve (AUC-ROC)
 *  - Binary Log-Loss (Cross-Entropy)
 *  - Expected Calibration Error (ECE with 10 bins)
 * 
 * Compares:
 *  - Baseline: Static moving average (last 5 attempts)
 *  - Proposed: Time-decayed Mastery Model (masteryModel.js)
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { recomputeConcept } = require('../../server/services/mastery/masteryModel');

// Calculate AUC-ROC using trapezoidal rule on ranked predictions
function calculateAucRoc(predictions) {
    // predictions: Array<{ pred: number, actual: number }>
    const sorted = predictions.slice().sort((a, b) => b.pred - a.pred);

    let totalPositives = 0;
    let totalNegatives = 0;

    for (const p of sorted) {
        if (p.actual === 1) totalPositives++;
        else totalNegatives++;
    }

    if (totalPositives === 0 || totalNegatives === 0) return 0.5;

    let truePositives = 0;
    let falsePositives = 0;
    let prevFp = 0;
    let prevTp = 0;
    let auc = 0;

    for (const p of sorted) {
        if (p.actual === 1) truePositives++;
        else falsePositives++;

        // Trapezoidal segment
        auc += (falsePositives - prevFp) * (truePositives + prevTp) / 2.0;
        prevFp = falsePositives;
        prevTp = truePositives;
    }

    return auc / (totalPositives * totalNegatives);
}

// Calculate Binary Log-Loss
function calculateLogLoss(predictions) {
    const eps = 1e-15;
    let totalLoss = 0;

    for (const p of predictions) {
        const y = p.actual;
        const pClamped = Math.max(eps, Math.min(1 - eps, p.pred));
        totalLoss += -(y * Math.log(pClamped) + (1 - y) * Math.log(1 - pClamped));
    }

    return totalLoss / predictions.length;
}

// Calculate Expected Calibration Error (ECE) with 10 equal-width bins
function calculateECE(predictions, numBins = 10) {
    const bins = Array.from({ length: numBins }, () => ({ sumPred: 0, sumActual: 0, count: 0 }));

    for (const p of predictions) {
        const binIdx = Math.min(numBins - 1, Math.floor(p.pred * numBins));
        bins[binIdx].sumPred += p.pred;
        bins[binIdx].sumActual += p.actual;
        bins[binIdx].count++;
    }

    let ece = 0;
    const n = predictions.length;

    for (const b of bins) {
        if (b.count > 0) {
            const acc = b.sumActual / b.count;
            const conf = b.sumPred / b.count;
            ece += (b.count / n) * Math.abs(acc - conf);
        }
    }

    return ece;
}

// Generate deterministic synthetic student learning sequences (50 students, 20 steps each)
function generateStudentSequences() {
    const students = [];
    const baseTime = Date.now() - (60 * 24 * 3600 * 1000); // 60 days ago

    for (let s = 1; s <= 50; s++) {
        // Latent true ability theta in [0.2, 0.9]
        const theta = 0.2 + (s / 50) * 0.7;
        const events = [];

        for (let t = 0; t < 20; t++) {
            // Learning progression: ability increases slightly with practice
            const effectiveP = Math.min(0.95, theta + (t * 0.015));
            // Deterministic pseudo-randomness based on student and step
            const pseudoRandom = Math.abs(Math.sin((s * 100) + (t * 37))) % 1;
            const isCorrect = pseudoRandom < effectiveP ? 1 : 0;
            const score = isCorrect ? 100 : 0;

            events.push({
                id: `ev_s${s}_t${t}`,
                studentId: `student_${s}`,
                conceptId: 'binary_search_trees',
                score,
                maxScore: 100,
                difficulty: t % 3 === 0 ? 'hard' : (t % 2 === 0 ? 'medium' : 'easy'),
                source: t % 5 === 0 ? 'assignment' : (t % 4 === 0 ? 'game' : 'quiz'),
                timestamp: new Date(baseTime + (t * 2.5 * 24 * 3600 * 1000)),
                isCorrect
            });
        }
        students.push(events);
    }
    return students;
}

function runBenchmark() {
    console.log('[KnowledgeTracing] Generating student learning sequences (50 students x 20 steps)...');
    const sequences = generateStudentSequences();

    const baselinePredictions = [];
    const masteryPredictions = [];

    for (const seq of sequences) {
        for (let t = 2; t < seq.length - 1; t++) {
            const history = seq.slice(0, t + 1);
            const nextEvent = seq[t + 1];
            const nextActual = nextEvent.isCorrect;

            // 1. Baseline: Static Moving Average over last 5 attempts
            const last5 = history.slice(-5);
            const movingAvg = (last5.reduce((sum, e) => sum + e.score, 0) / (last5.length * 100));
            baselinePredictions.push({ pred: movingAvg, actual: nextActual });

            // 2. Proposed: Time-decayed Mastery Model
            const mastery = recomputeConcept(history, nextEvent.timestamp);
            const masteryProb = mastery.score / 100.0;
            masteryPredictions.push({ pred: masteryProb, actual: nextActual });
        }
    }

    const baselineAuc = calculateAucRoc(baselinePredictions);
    const baselineLogLoss = calculateLogLoss(baselinePredictions);
    const baselineECE = calculateECE(baselinePredictions);

    const masteryAuc = calculateAucRoc(masteryPredictions);
    const masteryLogLoss = calculateLogLoss(masteryPredictions);
    const masteryECE = calculateECE(masteryPredictions);

    const results = {
        sampleSize: baselinePredictions.length,
        datasetType: 'SYNTHETIC_STANDARDIZED',
        baseline: {
            modelName: 'Static Moving Average (5-window)',
            aucRoc: Number(baselineAuc.toFixed(4)),
            logLoss: Number(baselineLogLoss.toFixed(4)),
            ece: Number(baselineECE.toFixed(4))
        },
        proposed: {
            modelName: 'Time-Decayed Multi-Factor Mastery Model',
            aucRoc: Number(masteryAuc.toFixed(4)),
            logLoss: Number(masteryLogLoss.toFixed(4)),
            ece: Number(masteryECE.toFixed(4))
        },
        deltas: {
            aucImprovement: Number((masteryAuc - baselineAuc).toFixed(4)),
            logLossReduction: Number((baselineLogLoss - masteryLogLoss).toFixed(4)),
            eceCalibrationImprovement: Number((baselineECE - masteryECE).toFixed(4))
        },
        timestamp: new Date().toISOString()
    };

    const outDir = path.join(__dirname, '..', 'results');
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, 'kt_benchmark.json'), JSON.stringify(results, null, 2), 'utf8');

    console.log('[KnowledgeTracing] Results:', JSON.stringify(results, null, 2));
    return results;
}

if (require.main === module) {
    runBenchmark();
}

module.exports = { runBenchmark, calculateAucRoc, calculateLogLoss, calculateECE };

