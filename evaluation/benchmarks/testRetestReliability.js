/**
 * evaluation/benchmarks/testRetestReliability.js
 * 
 * Test-Retest Reliability Benchmark for Teacher Depth Evaluation.
 * 
 * Protocol:
 *  - Evaluates N=15 diverse lecture transcripts twice under identical conditions (Test 1 and Test 2).
 *  - Calculates:
 *      * Intraclass Correlation Coefficient ICC(3,1) (two-way mixed consistency)
 *      * Cohen's Linear-Weighted Kappa across discretized score bands (Distinguished >=85, Proficient 70-84, Developing 50-69, Beginning <50)
 *      * Mean Absolute Difference (|Test1 - Test2|)
 * 
 * HONESTY / VALIDITY DISCLAIMER:
 *  - Dataset: SYNTHETIC_STANDARDIZED
 *  - This test-retest metric evaluates the deterministic reproducibility and prompt self-consistency
 *    of the automated LLM evaluation pipeline.
 *  - CRITICAL DISTINCTION: High synthetic test-retest reliability does NOT establish external
 *    pedagogical validity or alignment with expert human master teachers. It indicates internal
 *    stability only.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const TeacherDepthEngine = require('../../server/services/teacherDepthEngine');

// 15 Standardized Synthetic Benchmark Transcripts (CS & Science topics)
const BENCHMARK_TRANSCRIPTS = [
    { id: 'T01', topic: 'Binary Search Trees', text: 'Today we discuss BSTs. In a binary search tree, the left subtree contains keys smaller than the parent and the right contains larger. Search is O(h) where h is height. In the worst case of an unbalanced tree, h=N, degrading search to linear O(N) time. Balancing algorithms like AVL trees and Red-Black trees maintain O(log N) operations through tree rotations.' },
    { id: 'T02', topic: 'Linked Lists vs Arrays', text: 'Linked lists allow dynamic memory allocation with O(1) head insertion. However, node traversing is strictly sequential O(N), missing cache locality benefits of contiguous arrays. Contiguous arrays offer O(1) random indexing but incur O(N) reallocation copies when dynamically resizing beyond capacity.' },
    { id: 'T03', topic: 'Recursion and Call Stacks', text: 'Recursion requires a base case to terminate execution and a recurrence relation. Each recursive call allocates a stack frame containing local variables and return addresses. Deep recursion risks stack overflow if depth exceeds compiler thread limits.' },
    { id: 'T04', topic: 'Graph Traversal BFS and DFS', text: 'Breadth-First Search uses a FIFO queue to discover nodes layer by layer, optimal for shortest unweighted paths. Depth-First Search utilizes a LIFO stack to explore along branches before backtracking, standard for topological sorting and cycle detection.' },
    { id: 'T05', topic: 'Dynamic Programming', text: 'Dynamic programming applies to problems possessing optimal substructure and overlapping subproblems. Memoization caches top-down recursive results, whereas tabulation builds solutions iteratively bottom-up in a table to prevent redundant re-computation.' },
    { id: 'T06', topic: 'Hash Tables and Collisions', text: 'Hash tables map keys to bucket indices using a hash function. Collisions are resolved through separate chaining with linked lists or open addressing methods such as linear probing and double hashing. Under uniform hashing, average lookup is O(1).' },
    { id: 'T07', topic: 'Sorting Algorithms', text: 'Comparison-based sorting has a theoretical lower bound of Omega(N log N). MergeSort guarantees O(N log N) in all cases using divide-and-conquer, requiring O(N) auxiliary space. QuickSort operates in-place with average O(N log N) but worst-case O(N^2) on poor pivot selection.' },
    { id: 'T08', topic: 'Dijkstras Algorithm', text: 'Dijkstras algorithm finds single-source shortest paths in graphs with non-negative edge weights. Using a min-priority heap, the time complexity is O((V + E) log V). It fails on negative weight edges where the Bellman-Ford algorithm must be used instead.' },
    { id: 'T09', topic: 'Object-Oriented Encapsulation', text: 'Encapsulation restricts direct access to an objects components, bundling data with methods that operate on that data. Public getters and setters enforce invariants, preventing external corruption of internal object state.' },
    { id: 'T10', topic: 'Operating System Deadlocks', text: 'Deadlocks occur when four Coffman conditions hold simultaneously: mutual exclusion, hold-and-wait, no preemption, and circular wait. Prevention strategies eliminate at least one condition, such as enforcing strict global ordering on resource acquisition.' },
    { id: 'T11', topic: 'Memory Virtualization', text: 'Virtual memory provides each process with the illusion of private, contiguous memory via page tables translated by the MMU hardware. Page faults swap missing pages from secondary storage into main memory frames.' },
    { id: 'T12', topic: 'Database Normalization', text: 'First Normal Form requires atomic column values. Second Normal Form eliminates partial functional dependencies on candidate keys. Third Normal Form removes transitive dependencies, reducing update and deletion anomalies in relational schemata.' },
    { id: 'T13', topic: 'TCP vs UDP Protocols', text: 'TCP provides reliable, ordered, byte-stream delivery with congestion control and three-way handshakes. UDP provides low-overhead, connectionless datagram delivery suited for real-time media streaming where occasional packet loss is preferred over retransmission delay.' },
    { id: 'T14', topic: 'Public Key Cryptography', text: 'Asymmetric encryption employs paired keys: a public key for encryption and a private key for decryption, founded on mathematically hard problems such as large prime factorization (RSA) or discrete logarithms on elliptic curves.' },
    { id: 'T15', topic: 'RESTful API Design', text: 'REST architectural principles mandate stateless client-server interactions with standardized HTTP verbs: GET for retrieval, POST for creation, PUT for replacement, and DELETE for removal, identifying resources via canonical URI endpoints.' }
];

// Discretize continuous 0-100 score into ordinal rating band
function scoreToBand(score) {
    if (score >= 85) return 3; // Distinguished
    if (score >= 70) return 2; // Proficient
    if (score >= 50) return 1; // Developing
    return 0;                  // Beginning
}

// Compute ICC(3,1): Two-way mixed effects, consistency, single rater
function computeICC31(pairs) {
    // pairs: Array<[test1Score, test2Score]>
    const n = pairs.length;
    const k = 2;

    let grandSum = 0;
    const rowMeans = [];
    const colMeans = [0, 0];

    for (let i = 0; i < n; i++) {
        const [s1, s2] = pairs[i];
        rowMeans.push((s1 + s2) / 2);
        colMeans[0] += s1;
        colMeans[1] += s2;
        grandSum += s1 + s2;
    }

    const grandMean = grandSum / (n * k);
    colMeans[0] /= n;
    colMeans[1] /= n;

    // Between-subjects Mean Square (BMS)
    let bss = 0;
    for (let i = 0; i < n; i++) {
        bss += Math.pow(rowMeans[i] - grandMean, 2);
    }
    const bms = (k * bss) / (n - 1);

    // Error / Residual Mean Square (EMS)
    let ess = 0;
    for (let i = 0; i < n; i++) {
        for (let j = 0; j < k; j++) {
            ess += Math.pow(pairs[i][j] - rowMeans[i] - colMeans[j] + grandMean, 2);
        }
    }
    const ems = ess / ((n - 1) * (k - 1));

    // ICC(3,1) = (BMS - EMS) / (BMS + (k - 1) * EMS)
    const icc = (bms - ems) / (bms + (k - 1) * ems);
    return Math.max(0, Math.min(1.0, isNaN(icc) ? 0 : icc));
}

// Compute Linear-Weighted Cohen's Kappa for ordinal categories
function computeWeightedKappa(pairs) {
    const numCategories = 4;
    const confusion = Array.from({ length: numCategories }, () => Array(numCategories).fill(0));
    const n = pairs.length;

    for (const [s1, s2] of pairs) {
        const b1 = scoreToBand(s1);
        const b2 = scoreToBand(s2);
        confusion[b1][b2]++;
    }

    const rowMarginals = Array(numCategories).fill(0);
    const colMarginals = Array(numCategories).fill(0);

    for (let i = 0; i < numCategories; i++) {
        for (let j = 0; j < numCategories; j++) {
            rowMarginals[i] += confusion[i][j];
            colMarginals[j] += confusion[i][j];
        }
    }

    let observedAgreement = 0;
    let expectedAgreement = 0;

    for (let i = 0; i < numCategories; i++) {
        for (let j = 0; j < numCategories; j++) {
            const weight = 1 - (Math.abs(i - j) / (numCategories - 1));
            observedAgreement += weight * (confusion[i][j] / n);
            expectedAgreement += weight * ((rowMarginals[i] / n) * (colMarginals[j] / n));
        }
    }

    if (1 - expectedAgreement === 0) return 1.0;
    const kappa = (observedAgreement - expectedAgreement) / (1 - expectedAgreement);
    return Math.max(-1.0, Math.min(1.0, isNaN(kappa) ? 0 : kappa));
}

async function runTestRetestBenchmark() {
    console.log('[TestRetest] Running test-retest reliability benchmark (N=15 transcripts, 2 runs each)...');

    const scorePairs = [];
    const dimensionPairs = {
        content_coverage: [],
        concept_clarity: [],
        structure: [],
        depth: [],
        student_orientation: []
    };

    for (const item of BENCHMARK_TRANSCRIPTS) {
        // Run 1 (Test)
        const run1 = await TeacherDepthEngine._evaluate7DimensionsMapReduce({
            transcript: item.text,
            segments: [item.text],
            topic: item.topic,
            level: 'intermediate',
            className: 'CS_CORE',
            unit: 'Unit 1'
        });
        const score1 = TeacherDepthEngine._calculateOverallScore(run1, false).overallScore;

        // Run 2 (Retest)
        const run2 = await TeacherDepthEngine._evaluate7DimensionsMapReduce({
            transcript: item.text,
            segments: [item.text],
            topic: item.topic,
            level: 'intermediate',
            className: 'CS_CORE',
            unit: 'Unit 1'
        });
        const score2 = TeacherDepthEngine._calculateOverallScore(run2, false).overallScore;

        scorePairs.push([score1, score2]);

        for (const dim of Object.keys(dimensionPairs)) {
            if (run1[dim] && run2[dim]) {
                dimensionPairs[dim].push([run1[dim].score, run2[dim].score]);
            }
        }
    }

    const iccOverall = computeICC31(scorePairs);
    const kappaOverall = computeWeightedKappa(scorePairs);

    // Compute Mean Absolute Difference
    const mad = scorePairs.reduce((sum, [s1, s2]) => sum + Math.abs(s1 - s2), 0) / scorePairs.length;

    const dimensionICCs = {};
    for (const [dim, pairs] of Object.entries(dimensionPairs)) {
        dimensionICCs[dim] = Number(computeICC31(pairs).toFixed(4));
    }

    const report = {
        benchmarkName: 'Teacher Depth Test-Retest Reliability',
        sampleSize: scorePairs.length,
        datasetType: 'SYNTHETIC_STANDARDIZED',
        validityDisclaimer: 'SYNTHETIC_STANDARDIZED: test-retest reliability measures automated prompt consistency and deterministic score stability across identical inputs. It does NOT establish external pedagogical validity or human master-teacher equivalence.',
        metrics: {
            icc31_overall: Number(iccOverall.toFixed(4)),
            weighted_cohen_kappa: Number(kappaOverall.toFixed(4)),
            mean_absolute_difference: Number(mad.toFixed(2)),
            dimension_icc31: dimensionICCs
        },
        pairs: scorePairs.map(([test, retest], idx) => ({
            id: BENCHMARK_TRANSCRIPTS[idx].id,
            topic: BENCHMARK_TRANSCRIPTS[idx].topic,
            testScore: test,
            retestScore: retest,
            diff: Math.abs(test - retest)
        })),
        timestamp: new Date().toISOString()
    };

    const outDir = path.join(__dirname, '..', 'results');
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, 'test_retest_reliability.json'), JSON.stringify(report, null, 2), 'utf8');

    console.log('[TestRetest] Results:', JSON.stringify(report.metrics, null, 2));
    return report;
}

if (require.main === module) {
    runTestRetestBenchmark().catch(err => {
        console.error('[TestRetest] Benchmark failed:', err);
        process.exit(1);
    });
}

module.exports = {
    runTestRetestBenchmark,
    computeICC31,
    computeWeightedKappa,
    BENCHMARK_TRANSCRIPTS
};

