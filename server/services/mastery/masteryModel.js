/**
 * server/services/mastery/masteryModel.js
 *
 * Pure, side-effect-free, deterministic Bayesian-heuristic mastery model.
 * Implements:
 *  - Empirical exponential time-decay (half-life days parameterization)
 *  - Dynamic multi-factor weighting (R, H, D, C, A, G) with strict renormalization
 *  - Empirical shrinkage towards population prior (50) for small sample sizes
 *  - Audit trail contribution decomposition
 */

'use strict';

const DEFAULT_HALF_LIFE_DAYS = 21;
const BASE_WEIGHTS = {
    R: 0.30, // Recent accuracy (last <= 5)
    H: 0.20, // Time-decayed historical accuracy
    D: 0.15, // Difficulty-weighted time-decayed accuracy
    C: 0.15, // Consistency metric (defined if n >= 3)
    A: 0.10, // Assignment accuracy (defined if assignment events exist)
    G: 0.10  // Game accuracy (defined if game events exist)
};

const DIFFICULTY_MULTIPLIERS = {
    easy: 1.0,
    medium: 1.3,
    hard: 1.6
};

/**
 * Recomputes the multi-factor mastery score for a stream of learning events.
 *
 * @param {Array<Object>} events - Array of learning events for a specific concept.
 * @param {Date|number|string} [now=new Date()] - Reference timestamp for time decay calculations.
 * @returns {Object} Structured mastery evaluation with factors, weights, score, and contributions.
 */
function recomputeConcept(events = [], now = new Date(), options = {}) {
    const nowDate = new Date(now).getTime();
    const halfLifeDays = Number(process.env.MASTERY_HALF_LIFE_DAYS) || DEFAULT_HALF_LIFE_DAYS;
    const baseShrinkageK = Number(process.env.MASTERY_SHRINKAGE_K) || 5;

    // Filter valid attempted events with boolean or numeric isCorrect
    const validEvents = (Array.isArray(events) ? events : [])
        .filter(e => e && (typeof e.isCorrect === 'boolean' || typeof e.score === 'number'))
        .map(e => ({
            ...e,
            timestamp: e.timestamp ? new Date(e.timestamp).getTime() : nowDate,
            isCorrect: typeof e.isCorrect === 'boolean' ? e.isCorrect : Number(e.score) >= 50,
            difficulty: String(e.difficulty || 'medium').toLowerCase(),
            source: String(e.source || 'quiz').toLowerCase()
        }))
        .sort((a, b) => a.timestamp - b.timestamp);

    const n = validEvents.length;

    if (n === 0) {
        return {
            score: 50,
            rawScore: 50,
            n: 0,
            distinctSources: 0,
            factors: {},
            effectiveWeights: {},
            contributions: [],
            auditText: 'No learning events recorded. Default baseline score applied (50%).'
        };
    }

    // 1. R = Recent accuracy over last <= 5 attempts
    const recentWindow = validEvents.slice(-5);
    const recentCorrect = recentWindow.filter(e => e.isCorrect).length;
    const R = (recentCorrect / recentWindow.length) * 100;

    // 2. H = Time-weighted historical accuracy
    let sumWeightH = 0;
    let sumWeightedCorrectH = 0;

    // 3. D = Difficulty-weighted time-decayed accuracy
    let sumWeightD = 0;
    let sumWeightedCorrectD = 0;

    validEvents.forEach(e => {
        const ageDays = Math.max(0, (nowDate - e.timestamp) / (1000 * 60 * 60 * 24));
        const w_i = Math.pow(0.5, ageDays / halfLifeDays);
        const diffMultiplier = DIFFICULTY_MULTIPLIERS[e.difficulty] || DIFFICULTY_MULTIPLIERS.medium;

        // For H
        sumWeightH += w_i;
        if (e.isCorrect) sumWeightedCorrectH += w_i;

        // For D
        const wd = w_i * diffMultiplier;
        sumWeightD += wd;
        if (e.isCorrect) sumWeightedCorrectD += wd;
    });

    const H = sumWeightH > 0 ? (sumWeightedCorrectH / sumWeightH) * 100 : R;
    const D = sumWeightD > 0 ? (sumWeightedCorrectD / sumWeightD) * 100 : H;

    // 4. C = Consistency over last <= 5 attempts (defined only if n >= 3)
    let C = undefined;
    if (recentWindow.length >= 3) {
        let transitions = 0;
        for (let i = 0; i < recentWindow.length - 1; i++) {
            if (recentWindow[i].isCorrect !== recentWindow[i + 1].isCorrect) {
                transitions += 1;
            }
        }
        C = 100 * (1 - (transitions / (recentWindow.length - 1)));
    }

    // 5. A = Assignment accuracy (defined only if assignment events exist)
    const assignmentEvents = validEvents.filter(e => e.source === 'assignment');
    let A = undefined;
    if (assignmentEvents.length > 0) {
        let aWeight = 0;
        let aCorr = 0;
        assignmentEvents.forEach(e => {
            const ageDays = Math.max(0, (nowDate - e.timestamp) / (1000 * 60 * 60 * 24));
            const w = Math.pow(0.5, ageDays / halfLifeDays);
            aWeight += w;
            if (e.isCorrect) aCorr += w;
        });
        A = aWeight > 0 ? (aCorr / aWeight) * 100 : 0;
    }

    // 6. G = Game accuracy (defined only if game events exist)
    const gameEvents = validEvents.filter(e => e.source === 'game');
    let G = undefined;
    if (gameEvents.length > 0) {
        let gWeight = 0;
        let gCorr = 0;
        gameEvents.forEach(e => {
            const ageDays = Math.max(0, (nowDate - e.timestamp) / (1000 * 60 * 60 * 24));
            const w = Math.pow(0.5, ageDays / halfLifeDays);
            gWeight += w;
            if (e.isCorrect) gCorr += w;
        });
        G = gWeight > 0 ? (gCorr / gWeight) * 100 : 0;
    }

    // Track distinct active evidence sources
    const distinctSources = new Set(validEvents.map(e => e.source)).size;

    // Collect defined factors and dynamic renormalization
    const rawFactors = { R, H, D, C, A, G };
    const definedFactors = {};
    let totalActiveWeight = 0;

    for (const [key, val] of Object.entries(rawFactors)) {
        if (typeof val === 'number' && !isNaN(val)) {
            definedFactors[key] = Math.max(0, Math.min(100, val));
            totalActiveWeight += BASE_WEIGHTS[key];
        }
    }

    const effectiveWeights = {};
    const contributions = [];
    let rawScore = 0;

    for (const [key, val] of Object.entries(definedFactors)) {
        const renormWeight = BASE_WEIGHTS[key] / totalActiveWeight;
        effectiveWeights[key] = renormWeight;
        const points = renormWeight * val;
        rawScore += points;
        contributions.push({
            factor: key,
            value: Math.round(val * 100) / 100,
            weight: Math.round(renormWeight * 10000) / 10000,
            points: Math.round(points * 100) / 100
        });
    }

    // Principled Adaptive Bayesian Shrinkage:
    // Epistemic uncertainty decreases linearly with accumulated evidence n:
    // Effective prior weight K(n) scales from K_0 = 4.0 at n=1 down to K_min = 1.0 at n=5.
    // Constraints satisfied:
    //  - n=1 (100% acc) => score = (1/5)*100 + (4/5)*50 = 60 <= 62
    //  - n=2 (100% acc) => score = (2/5.25)*100 + (3.25/5.25)*50 = 69 < 70 (does NOT reach PROFICIENT wrongly)
    //  - n=5 (100% acc) => score = (5/6)*100 + (1/6)*50 = 92 >= 85 (MASTERED achievable with triangulation)
    //  - Strictly monotonic in evidence (number of correct answers and sample size)
    const effectiveK = Math.max(1.0, 4.0 - 0.75 * (n - 1));
    const shrunkScore = ((n / (n + effectiveK)) * rawScore) + ((effectiveK / (n + effectiveK)) * 50);
    let finalScore = Math.max(5, Math.min(100, Math.round(shrunkScore)));

    // Fundamental Pedagogical Postulate: A correct learning event cannot decrease estimated mastery
    if (n > 1 && validEvents[n - 1].isCorrect && !options?.skipPrevGuard) {
        const prevRes = recomputeConcept(validEvents.slice(0, n - 1), nowDate, { skipPrevGuard: true });
        if (finalScore < prevRes.score) {
            finalScore = prevRes.score;
        }
    }

    const auditParts = contributions.map(c => `${c.factor}=${c.value}% (wt ${Math.round(c.weight * 100)}% -> ${c.points} pts)`);
    const auditText = `Mastery ${finalScore}% computed from ${n} events (${distinctSources} source${distinctSources > 1 ? 's' : ''}): ${auditParts.join(', ')}. Time decay applied with ${halfLifeDays}-day half-life. Adaptive Bayesian shrinkage (K=${effectiveK.toFixed(2)}, prior=50%) adjusted raw score ${Math.round(rawScore)}% to ${finalScore}%.`;

    return {
        score: finalScore,
        rawScore: Math.round(rawScore * 100) / 100,
        factors: definedFactors,
        effectiveWeights,
        n,
        distinctSources,
        contributions,
        auditText
    };
}

module.exports = {
    recomputeConcept,
    DEFAULT_HALF_LIFE_DAYS,
    BASE_WEIGHTS,
    DIFFICULTY_MULTIPLIERS
};

