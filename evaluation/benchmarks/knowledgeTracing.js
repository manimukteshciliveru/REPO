/**
 * evaluation/benchmarks/knowledgeTracing.js
 * 
 * Benchmark Knowledge Tracing Performance:
 * Evaluates mastery score at step t predicting correctness at step t+1.
 * 
 * Baselines & Models compared:
 *  - Chance baseline (p = 0.5, logLoss ~ 0.693)
 *  - Majority-class baseline (p = mean training accuracy)
 *  - Performance Factors Analysis (PFA: logistic regression on successes/failures)
 *  - Static moving average (last 5 attempts)
 *  - Proposed: Time-decayed Adaptive-Shrinkage Mastery Model
 * 
 * Evaluation protocol:
 *  - Time-based train (steps 0..11) / test (steps 12..19) split per student sequence
 *  - Metrics: AUC-ROC, Binary Log-Loss, Expected Calibration Error (ECE 10-bin)
 *  - Dataset: SYNTHETIC_STANDARDIZED
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { recomputeConcept } = require('../../server/services/mastery/masteryModel');

function sigmoid(z) {
    return 1 / (1 + Math.exp(-Math.max(-20, Math.min(20, z))));
}

// Calculate AUC-ROC using trapezoidal rule on ranked predictions
function calculateAucRoc(predictions) {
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

    return totalLoss / Math.max(1, predictions.length);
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
    const n = Math.max(1, predictions.length);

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
    const baseTime = Date.now() - (60 * 24 * 3600 * 1000);

    for (let s = 1; s <= 50; s++) {
        const theta = 0.2 + (s / 50) * 0.7;
        const events = [];

        for (let t = 0; t < 20; t++) {
            const effectiveP = Math.min(0.95, theta + (t * 0.015));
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

// Fit simple logistic regression for PFA on training data: P(Y=1) = sigmoid(beta0 + gamma*successes + rho*failures)
function fitPFA(trainPairs) {
    let beta0 = 0.0;
    let gamma = 0.1;
    let rho = -0.1;
    const lr = 0.01;
    const epochs = 100;

    for (let ep = 0; ep < epochs; ep++) {
        let g0 = 0, g1 = 0, g2 = 0;
        for (const item of trainPairs) {
            const pred = sigmoid(beta0 + gamma * item.succ + rho * item.fail);
            const err = pred - item.actual;
            g0 += err;
            g1 += err * item.succ;
            g2 += err * item.fail;
        }
        const m = trainPairs.length || 1;
        beta0 -= lr * (g0 / m);
        gamma -= lr * (g1 / m);
        rho -= lr * (g2 / m);
    }

    return { beta0, gamma, rho };
}

function runBenchmark() {
    console.log('[KnowledgeTracing] Generating standardized synthetic sequences (50 students x 20 steps)...');
    const sequences = generateStudentSequences();

    // Time-based split: steps 0..11 train (60%), steps 12..19 test (40%)
    const trainData = [];
    const testData = [];

    for (const seq of sequences) {
        let succ = 0;
        let fail = 0;
        for (let t = 0; t < seq.length - 1; t++) {
            const hist = seq.slice(0, t + 1);
            const nextEvent = seq[t + 1];
            if (nextEvent.isCorrect === 1) succ++; else fail++;

            const entry = {
                history: hist,
                nextEvent,
                succ,
                fail,
                actual: nextEvent.isCorrect,
                step: t + 1
            };

            if (t + 1 < 12) {
                trainData.push(entry);
            } else {
                testData.push(entry);
            }
        }
    }

    // Train majority-class probability
    const trainMeanAcc = trainData.reduce((acc, d) => acc + d.actual, 0) / Math.max(1, trainData.length);

    // Fit PFA model weights
    const pfaWeights = fitPFA(trainData);

    // Predictions on held-out test split
    const chancePreds = [];
    const majorityPreds = [];
    const pfaPreds = [];
    const movingAvgPreds = [];
    const masteryPreds = [];

    for (const item of testData) {
        const actual = item.actual;

        // 1. Chance baseline: 0.5 constant
        chancePreds.push({ pred: 0.5, actual });

        // 2. Majority class baseline: trainMeanAcc constant
        majorityPreds.push({ pred: trainMeanAcc, actual });

        // 3. PFA baseline
        const pfaProb = sigmoid(pfaWeights.beta0 + pfaWeights.gamma * item.succ + pfaWeights.rho * item.fail);
        pfaPreds.push({ pred: pfaProb, actual });

        // 4. Moving Average (last 5)
        const last5 = item.history.slice(-5);
        const movingAvg = (last5.reduce((sum, e) => sum + e.score, 0) / (last5.length * 100));
        movingAvgPreds.push({ pred: movingAvg, actual });

        // 5. Proposed Mastery Model
        const mastery = recomputeConcept(item.history, item.nextEvent.timestamp);
        masteryPreds.push({ pred: mastery.score / 100.0, actual });
    }

    const compileMetrics = (preds, name) => ({
        modelName: name,
        aucRoc: Number(calculateAucRoc(preds).toFixed(4)),
        logLoss: Number(calculateLogLoss(preds).toFixed(4)),
        ece: Number(calculateECE(preds).toFixed(4))
    });

    const results = {
        sampleSizeTrain: trainData.length,
        sampleSizeTest: testData.length,
        datasetType: 'SYNTHETIC_STANDARDIZED',
        splitProtocol: 'time_based_60_40',
        pfaWeights: {
            intercept_beta0: Number(pfaWeights.beta0.toFixed(4)),
            success_gamma: Number(pfaWeights.gamma.toFixed(4)),
            failure_rho: Number(pfaWeights.rho.toFixed(4))
        },
        models: {
            chance: compileMetrics(chancePreds, 'Chance (p=0.5)'),
            majorityClass: compileMetrics(majorityPreds, `Majority Class (p=${trainMeanAcc.toFixed(3)})`),
            pfa: compileMetrics(pfaPreds, 'Performance Factors Analysis (PFA)'),
            movingAverage5: compileMetrics(movingAvgPreds, 'Moving Average (5-window)'),
            proposedMastery: compileMetrics(masteryPreds, 'Proposed Adaptive-Shrinkage Mastery Model')
        },
        deltasVsMovingAvg: {
            aucDelta: Number((calculateAucRoc(masteryPreds) - calculateAucRoc(movingAvgPreds)).toFixed(4)),
            logLossDelta: Number((calculateLogLoss(movingAvgPreds) - calculateLogLoss(masteryPreds)).toFixed(4)),
            eceDelta: Number((calculateECE(movingAvgPreds) - calculateECE(masteryPreds)).toFixed(4))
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

module.exports = { runBenchmark, calculateAucRoc, calculateLogLoss, calculateECE, fitPFA };
