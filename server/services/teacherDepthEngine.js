/**
 * server/services/teacherDepthEngine.js
 *
 * Teacher Depth Analysis Engine
 * ─────────────────────────────────────────────────────────────────────────────
 * Analyzes a teacher's audio/lecture transcript across 10 scoring dimensions:
 *
 *  1.  conceptCoverage      - Were all key concepts in the topic covered?
 *  2.  depthAdequacy        - Were concepts explained deep enough for the class level?
 *  3.  prerequisiteHandling - Did the teacher establish prerequisites first?
 *  4.  structuralFlow       - Was the lecture logically sequenced?
 *  5.  analogyQuality       - Were clear real-world analogies used?
 *  6.  exampleRichness      - Were concrete worked examples provided?
 *  7.  mistakeAwareness     - Were common student misconceptions addressed?
 *  8.  clarityOfSpeech      - Was pacing & language clarity appropriate?
 *  9.  studentEngagement    - Were probing questions / pauses used?
 *  10. summaryCompleteness  - Was a solid recap/golden rules summary given?
 *
 * Also tracks per-class progress ledger:
 *  - What was taught, at what depth, to which class, on which date.
 *  - Prerequisite mapping (was each concept properly anchored?).
 */

'use strict';

const fs = require('fs');
const path = require('path');
const Groq = require('groq-sdk');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const EcoSyncEngine = require('./ecosyncEngine');

const TEACHER_DATA_DIR = path.join(__dirname, '..', 'storage', 'teacher_depth');
const PROFILES_FILE    = path.join(TEACHER_DATA_DIR, 'teacher_profiles.json');
const SESSIONS_FILE    = path.join(TEACHER_DATA_DIR, 'depth_sessions.json');
const LEDGER_FILE      = path.join(TEACHER_DATA_DIR, 'class_ledger.json');

// ─── Storage helpers ─────────────────────────────────────────────────────────

function ensureDir() {
    if (!fs.existsSync(TEACHER_DATA_DIR)) {
        fs.mkdirSync(TEACHER_DATA_DIR, { recursive: true });
    }
}

function readJson(filePath, def = {}) {
    ensureDir();
    if (!fs.existsSync(filePath)) {
        fs.writeFileSync(filePath, JSON.stringify(def, null, 2), 'utf8');
        return def;
    }
    try { return JSON.parse(fs.readFileSync(filePath, 'utf8')); }
    catch (_) { return def; }
}

function writeJson(filePath, data) {
    ensureDir();
    try {
        const tmp = `${filePath}.tmp.${Date.now()}`;
        fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
        fs.renameSync(tmp, filePath);
        return true;
    } catch (e) {
        try { fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8'); } catch (_) {}
        return false;
    }
}

// ─── Scoring Rubric Definitions ──────────────────────────────────────────────

const SCORING_DIMENSIONS = [
    {
        id: 'conceptCoverage',
        label: 'Concept Coverage',
        description: 'Were all key sub-concepts of the topic addressed in the lecture?',
        maxScore: 10,
        icon: '📚'
    },
    {
        id: 'depthAdequacy',
        label: 'Depth Adequacy',
        description: 'Were concepts explained with sufficient rigor for the target class level (e.g., syntax, internal mechanics, edge cases)?',
        maxScore: 10,
        icon: '🔬'
    },
    {
        id: 'prerequisiteHandling',
        label: 'Prerequisite Anchoring',
        description: 'Did the teacher properly establish prerequisite knowledge before introducing dependent concepts?',
        maxScore: 10,
        icon: '🔗'
    },
    {
        id: 'structuralFlow',
        label: 'Logical Flow & Structure',
        description: 'Was the lecture organized in a clear, progressive sequence from fundamentals to advanced?',
        maxScore: 10,
        icon: '📐'
    },
    {
        id: 'analogyQuality',
        label: 'Analogy & Real-World Bridge',
        description: 'Did the teacher use physical or everyday analogies to make abstract concepts tangible?',
        maxScore: 10,
        icon: '🌉'
    },
    {
        id: 'exampleRichness',
        label: 'Worked Example Richness',
        description: 'Were concrete worked examples provided at multiple difficulty levels to reinforce the concept?',
        maxScore: 10,
        icon: '✏️'
    },
    {
        id: 'mistakeAwareness',
        label: 'Misconception Prevention',
        description: 'Did the teacher proactively address common student mistakes or cognitive traps related to this topic?',
        maxScore: 10,
        icon: '⚠️'
    },
    {
        id: 'clarityOfSpeech',
        label: 'Clarity & Pacing',
        description: 'Was the lecture pacing appropriate? Were technical terms defined on first use? Were filler words or unclear phrases minimized?',
        maxScore: 10,
        icon: '🎙️'
    },
    {
        id: 'studentEngagement',
        label: 'Student Engagement Signals',
        description: 'Did the teacher ask probing questions, pause for student reflection, or encourage participation?',
        maxScore: 10,
        icon: '🤝'
    },
    {
        id: 'summaryCompleteness',
        label: 'Summary & Takeaways',
        description: 'Did the teacher close with a clear recap, golden rules, or next-steps connecting to the curriculum?',
        maxScore: 10,
        icon: '🏁'
    }
];

// ─── LLM Caller (same resilient cascade pattern as ecosyncEngine) ─────────────

async function callLlm(prompt, system = '') {
    if (process.env.GROQ_API_KEY) {
        for (const model of ['llama-3.3-70b-versatile', 'llama3-8b-8192']) {
            try {
                const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
                const res = await groq.chat.completions.create({
                    model,
                    messages: [
                        ...(system ? [{ role: 'system', content: system }] : []),
                        { role: 'user', content: prompt }
                    ],
                    max_tokens: 3000,
                    temperature: 0.15
                });
                const text = res.choices?.[0]?.message?.content;
                if (text) return text;
            } catch (_) {}
        }
    }
    if (process.env.GEMINI_API_KEY) {
        try {
            const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
            const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
            const res = await model.generateContent(system ? `${system}\n\n${prompt}` : prompt);
            const text = res.response?.text();
            if (text) return text;
        } catch (_) {}
    }
    return null;
}

function safeParseJson(raw) {
    if (!raw) return null;
    let c = raw.replace(/^```json\s*/im, '').replace(/^```\s*/im, '').replace(/\s*```$/m, '').trim();
    try { return JSON.parse(c); } catch (_) {}
    const fb = c.indexOf('{'), lb = c.lastIndexOf('}');
    if (fb !== -1 && lb > fb) {
        try { return JSON.parse(c.substring(fb, lb + 1)); } catch (_) {}
        try { return JSON.parse(c.substring(fb, lb + 1).replace(/,\s*}/g, '}').replace(/,\s*]/g, ']')); } catch (_) {}
    }
    return null;
}

// ─── Core Analysis Engine ─────────────────────────────────────────────────────

class TeacherDepthEngine {

    /**
     * Main entry point: full 10-dimension analysis of a lecture transcript.
     * @param {object} params
     * @param {string} params.transcript    - Full lecture transcript text
     * @param {string} params.topic         - Declared topic of the lecture (e.g. "Linked Lists")
     * @param {string} params.className     - Class identifier (e.g. "CS101", "3rd Year B.Tech")
     * @param {string} params.teacherId     - Teacher user ID
     * @param {string} params.teacherName   - Teacher display name
     * @param {string} [params.level]       - Target level: 'beginner' | 'intermediate' | 'advanced'
     * @param {number} [params.durationSec] - Lecture duration in seconds
     * @param {string} [params.audioTitle]  - Original file/recording name
     */
    static async analyzeDepth({
        transcript, topic, className, teacherId, teacherName,
        level = 'intermediate', durationSec = 0, audioTitle = ''
    }) {
        if (!transcript || transcript.trim().length < 50) {
            return { success: false, error: 'Transcript too short to analyze (minimum 50 characters).' };
        }

        const sessionId = `tdepth_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;

        // ── Step 1: LLM-powered 10-dimension scoring ──────────────────────────
        const scores = await this._scoreDimensions({ transcript, topic, level, className });

        // ── Step 2: Identify stuck / lacking points ────────────────────────────
        const weaknessAnalysis = await this._identifyWeakPoints({ transcript, topic, scores });

        // ── Step 3: Concept coverage gap detection ─────────────────────────────
        const coverageGaps = await this._detectCoverageGaps({ transcript, topic, level });

        // ── Step 4: Pacing & timestamp analysis ───────────────────────────────
        const pacingInsights = this._analyzePacing(transcript, durationSec);

        // ── Step 5: Prerequisite handling check ───────────────────────────────
        const prereqInsights = await this._checkPrerequisiteHandling({ transcript, topic });

        // ── Step 6: Improvement roadmap generation ────────────────────────────
        const improvementPlan = await this._generateImprovementPlan({ scores, weaknessAnalysis, coverageGaps, topic });

        // ── Step 7: Compute aggregate score ───────────────────────────────────
        const totalScore  = Object.values(scores).reduce((sum, s) => sum + (s.score || 0), 0);
        const maxTotal    = SCORING_DIMENSIONS.length * 10;
        const percentage  = Math.round((totalScore / maxTotal) * 100);
        const grade       = this._computeGrade(percentage);

        // ── Persist session ───────────────────────────────────────────────────
        const sessionRecord = {
            sessionId,
            teacherId,
            teacherName,
            topic,
            className,
            level,
            durationSec,
            audioTitle,
            transcript: transcript.substring(0, 500) + (transcript.length > 500 ? '…' : ''),
            scores,
            totalScore,
            maxTotal,
            percentage,
            grade,
            weaknessAnalysis,
            coverageGaps,
            pacingInsights,
            prereqInsights,
            improvementPlan,
            analyzedAt: new Date().toISOString()
        };

        this._persistSession(sessionId, sessionRecord);
        this._updateTeacherProfile(teacherId, teacherName, sessionRecord);
        this._updateClassLedger(teacherId, className, topic, sessionRecord);

        return { success: true, sessionId, ...sessionRecord };
    }

    // ─── Dimension Scoring via LLM ─────────────────────────────────────────────

    static async _scoreDimensions({ transcript, topic, level, className }) {
        const dimensionDescriptions = SCORING_DIMENSIONS
            .map(d => `  - ${d.id} (${d.label}, max 10): ${d.description}`)
            .join('\n');

        const prompt = `You are an expert pedagogical evaluator assessing a teacher's lecture.

TOPIC: "${topic}"
TARGET CLASS LEVEL: ${level} (${className})
LECTURE TRANSCRIPT:
"""
${transcript.substring(0, 4000)}
"""

Score this lecture on EACH of the following 10 dimensions from 0 to 10.
Be strict, realistic, and evidence-based. Do NOT give inflated scores.

Dimensions:
${dimensionDescriptions}

For each dimension provide:
- score: integer 0-10
- rationale: 1-2 sentence evidence-based justification
- keyQuote: the most relevant excerpt from the transcript (or "Not found" if absent)

Return ONLY a valid JSON object:
{
  "conceptCoverage":     { "score": N, "rationale": "...", "keyQuote": "..." },
  "depthAdequacy":       { "score": N, "rationale": "...", "keyQuote": "..." },
  "prerequisiteHandling":{ "score": N, "rationale": "...", "keyQuote": "..." },
  "structuralFlow":      { "score": N, "rationale": "...", "keyQuote": "..." },
  "analogyQuality":      { "score": N, "rationale": "...", "keyQuote": "..." },
  "exampleRichness":     { "score": N, "rationale": "...", "keyQuote": "..." },
  "mistakeAwareness":    { "score": N, "rationale": "...", "keyQuote": "..." },
  "clarityOfSpeech":     { "score": N, "rationale": "...", "keyQuote": "..." },
  "studentEngagement":   { "score": N, "rationale": "...", "keyQuote": "..." },
  "summaryCompleteness": { "score": N, "rationale": "...", "keyQuote": "..." }
}`;

        const raw = await callLlm(prompt, 'You are a strict, evidence-based pedagogical scoring engine. Return only valid JSON.');
        const parsed = safeParseJson(raw);

        // Validate & fill defaults
        const result = {};
        for (const dim of SCORING_DIMENSIONS) {
            const got = parsed?.[dim.id];
            result[dim.id] = {
                label: dim.label,
                icon: dim.icon,
                score: typeof got?.score === 'number' ? Math.min(10, Math.max(0, Math.round(got.score))) : 5,
                rationale: got?.rationale || 'Could not analyze this dimension.',
                keyQuote: got?.keyQuote || 'Not found'
            };
        }
        return result;
    }

    // ─── Weakness / Stuck-Point Identification ─────────────────────────────────

    static async _identifyWeakPoints({ transcript, topic, scores }) {
        const weakDimensions = Object.entries(scores)
            .filter(([, v]) => v.score < 7)
            .map(([k, v]) => `${k} (score: ${v.score}/10): ${v.rationale}`)
            .join('\n');

        if (!weakDimensions) {
            return {
                stuckMoments: [],
                underExplainedSegments: [],
                missedOpportunities: []
            };
        }

        const prompt = `A teacher gave a lecture on "${topic}".
The following dimensions scored below 7/10:
${weakDimensions}

TRANSCRIPT EXCERPT:
"""
${transcript.substring(0, 3000)}
"""

Identify:
1. stuckMoments: Exact moments/phrases where teacher seemed uncertain, repeated themselves, or trailed off (list max 3, each with "quote" and "issue")
2. underExplainedSegments: Topics mentioned but not explained deeply enough (list max 4, each with "segment" and "whatWasMissing")
3. missedOpportunities: Moments where teacher could have done much better with a simple addition (list max 3, each with "moment" and "suggestion")

Return ONLY valid JSON:
{
  "stuckMoments": [{ "quote": "...", "issue": "..." }],
  "underExplainedSegments": [{ "segment": "...", "whatWasMissing": "..." }],
  "missedOpportunities": [{ "moment": "...", "suggestion": "..." }]
}`;

        const raw = await callLlm(prompt, 'You are a critical but constructive lecture quality analyst. Return only valid JSON.');
        return safeParseJson(raw) || { stuckMoments: [], underExplainedSegments: [], missedOpportunities: [] };
    }

    // ─── Coverage Gap Detection ────────────────────────────────────────────────

    static async _detectCoverageGaps({ transcript, topic, level }) {
        const prompt = `You are a curriculum expert for "${topic}" at ${level} level.

Based on this transcript excerpt:
"""
${transcript.substring(0, 3000)}
"""

Identify:
1. conceptsCovered: List of CS concepts actually well-explained (max 8)
2. conceptsMissed: Important concepts for this topic that were NOT covered or only briefly mentioned (max 6, with priority: 'critical' | 'important' | 'nice-to-have')
3. prerequisitesMentioned: Prerequisites explicitly mentioned or established
4. prerequisitesMissed: Prerequisites that should have been verified/established first

Return ONLY valid JSON:
{
  "conceptsCovered": ["...", "..."],
  "conceptsMissed": [{ "concept": "...", "priority": "critical|important|nice-to-have", "reason": "..." }],
  "prerequisitesMentioned": ["..."],
  "prerequisitesMissed": ["..."]
}`;

        const raw = await callLlm(prompt, 'You are a curriculum coverage analyst. Return only valid JSON.');
        return safeParseJson(raw) || {
            conceptsCovered: [],
            conceptsMissed: [],
            prerequisitesMentioned: [],
            prerequisitesMissed: []
        };
    }

    // ─── Pacing Analysis (deterministic, no LLM needed) ──────────────────────

    static _analyzePacing(transcript, durationSec) {
        const words = transcript.trim().split(/\s+/).filter(Boolean);
        const wordCount = words.length;
        const wordsPerMinute = durationSec > 0 ? Math.round((wordCount / durationSec) * 60) : null;

        // Detect repetition patterns
        const sentences = transcript.split(/[.!?]+/).filter(s => s.trim().length > 10);
        const duplicates = [];
        const seen = new Set();
        for (const s of sentences) {
            const norm = s.trim().toLowerCase().replace(/\s+/g, ' ');
            if (seen.has(norm)) duplicates.push(s.trim());
            seen.add(norm);
        }

        // Detect filler words
        const fillers = ['um', 'uh', 'like', 'you know', 'basically', 'so so', 'right right', 'okay okay'];
        const fillerCounts = {};
        const lower = transcript.toLowerCase();
        for (const f of fillers) {
            const count = (lower.match(new RegExp(`\\b${f}\\b`, 'g')) || []).length;
            if (count > 2) fillerCounts[f] = count;
        }

        // Detect long pauses or "..." in transcript
        const pauseIndicators = (transcript.match(/\.\.\.|<pause>|\[pause\]|\[silence\]/gi) || []).length;

        let pacingLabel = 'Normal';
        if (wordsPerMinute !== null) {
            if (wordsPerMinute < 90) pacingLabel = 'Too Slow';
            else if (wordsPerMinute > 180) pacingLabel = 'Too Fast';
            else if (wordsPerMinute >= 120 && wordsPerMinute <= 150) pacingLabel = 'Ideal';
        }

        return {
            wordCount,
            wordsPerMinute,
            pacingLabel,
            pacingAdvice: wordsPerMinute
                ? `${pacingLabel} (${wordsPerMinute} wpm). Ideal academic lecture pace is 120-150 wpm.`
                : 'Duration not provided; pacing rate cannot be computed.',
            fillerWords: fillerCounts,
            fillerWarning: Object.keys(fillerCounts).length > 0
                ? `Detected excessive filler words: ${Object.entries(fillerCounts).map(([w, c]) => `"${w}" (${c}×)`).join(', ')}.`
                : null,
            repetitions: duplicates.slice(0, 3),
            pauseCount: pauseIndicators
        };
    }

    // ─── Prerequisite Handling Check ──────────────────────────────────────────

    static async _checkPrerequisiteHandling({ transcript, topic }) {
        const prompt = `Analyze this lecture transcript on "${topic}".

TRANSCRIPT:
"""
${transcript.substring(0, 2500)}
"""

Assess:
1. Did the teacher verify or establish prerequisites before introducing the main concept?
2. What level of prior knowledge does this lecture assume?
3. Are there any "knowledge jumps" where the teacher assumed knowledge without establishing it?

Return ONLY valid JSON:
{
  "assumedKnowledgeLevel": "none | basic | intermediate | advanced",
  "prerequisitesEstablished": ["..."],
  "knowledgeJumps": [{ "jump": "...", "recommendation": "..." }],
  "overallRating": "excellent | adequate | insufficient",
  "advice": "..."
}`;

        const raw = await callLlm(prompt, 'You are a curriculum prerequisite analyst. Return only valid JSON.');
        return safeParseJson(raw) || {
            assumedKnowledgeLevel: 'unknown',
            prerequisitesEstablished: [],
            knowledgeJumps: [],
            overallRating: 'unknown',
            advice: 'Could not analyze prerequisite handling.'
        };
    }

    // ─── Improvement Plan Generator ───────────────────────────────────────────

    static async _generateImprovementPlan({ scores, weaknessAnalysis, coverageGaps, topic }) {
        const lowScorers = Object.entries(scores)
            .filter(([, v]) => v.score < 7)
            .sort((a, b) => a[1].score - b[1].score)
            .slice(0, 5);

        const missedCritical = (coverageGaps.conceptsMissed || [])
            .filter(c => c.priority === 'critical')
            .map(c => c.concept)
            .join(', ');

        const prompt = `You are a master teacher coach generating a personalized improvement plan.

Topic: "${topic}"

LOWEST SCORING AREAS (priority):
${lowScorers.map(([k, v]) => `- ${k}: ${v.score}/10 — ${v.rationale}`).join('\n')}

CRITICAL COVERAGE GAPS: ${missedCritical || 'None identified'}

Generate a practical, actionable, and empathetic improvement plan with:
1. immediateActions: 3 things the teacher should do BEFORE their NEXT lecture on this topic (quick wins)
2. shortTermGoals: 3 pedagogical skills to develop over the next 2-4 weeks  
3. resourceSuggestions: 2-3 specific teaching technique resources or frameworks to study
4. nextLectureOutline: A brief 5-point suggested outline for re-teaching this topic better
5. encouragement: A warm, motivating closing message (2 sentences)

Return ONLY valid JSON:
{
  "immediateActions": ["...", "...", "..."],
  "shortTermGoals": ["...", "...", "..."],
  "resourceSuggestions": [{ "resource": "...", "why": "..." }],
  "nextLectureOutline": ["...", "...", "...", "...", "..."],
  "encouragement": "..."
}`;

        const raw = await callLlm(prompt, 'You are an empathetic, expert teacher coach. Return only valid JSON.');
        return safeParseJson(raw) || {
            immediateActions: ['Review the lowest-scoring dimensions and add a concrete example for each.', 'Prepare a 1-sentence analogy for the core concept.', 'Add a 3-question prerequisite check at the start of the next lecture.'],
            shortTermGoals: ['Practice Socratic questioning techniques.', 'Develop a standard lecture template with analogy + trace table.', 'Record and self-review one lecture per week.'],
            resourceSuggestions: [{ resource: 'The Feynman Technique', why: 'Forces clear simple explanation' }],
            nextLectureOutline: ['Prerequisites check', 'Core syntax blueprint', 'Physical analogy', 'Dry-run trace', 'Common mistakes lab'],
            encouragement: 'Every analysis is a step toward excellence. Your students are fortunate to have a teacher who seeks to improve!'
        };
    }

    // ─── Grade Computation ────────────────────────────────────────────────────

    static _computeGrade(percentage) {
        if (percentage >= 90) return { letter: 'A+', label: 'Masterclass Delivery', color: '#22c55e' };
        if (percentage >= 80) return { letter: 'A',  label: 'Excellent Teaching',  color: '#4ade80' };
        if (percentage >= 70) return { letter: 'B+', label: 'Strong Performance',  color: '#86efac' };
        if (percentage >= 60) return { letter: 'B',  label: 'Good Baseline',       color: '#fbbf24' };
        if (percentage >= 50) return { letter: 'C',  label: 'Needs Improvement',   color: '#fb923c' };
        return                         { letter: 'D',  label: 'Significant Gaps',   color: '#ef4444' };
    }

    // ─── Persistence ──────────────────────────────────────────────────────────

    static _persistSession(sessionId, record) {
        const all = readJson(SESSIONS_FILE, {});
        all[sessionId] = record;
        writeJson(SESSIONS_FILE, all);
    }

    static _updateTeacherProfile(teacherId, teacherName, record) {
        const all = readJson(PROFILES_FILE, {});
        if (!all[teacherId]) {
            all[teacherId] = {
                teacherId,
                teacherName,
                totalSessions: 0,
                averageScores: {},
                sessionHistory: [],
                createdAt: new Date().toISOString()
            };
        }

        const profile = all[teacherId];
        profile.teacherName = teacherName;
        profile.totalSessions = (profile.totalSessions || 0) + 1;

        // Rolling average per dimension
        for (const [dim, val] of Object.entries(record.scores)) {
            if (!profile.averageScores[dim]) {
                profile.averageScores[dim] = { sum: 0, count: 0, current: 0 };
            }
            profile.averageScores[dim].sum   += val.score;
            profile.averageScores[dim].count += 1;
            profile.averageScores[dim].current = Math.round(
                profile.averageScores[dim].sum / profile.averageScores[dim].count
            );
        }

        // Keep last 20 sessions in history
        profile.sessionHistory.unshift({
            sessionId: record.sessionId,
            topic: record.topic,
            className: record.className,
            percentage: record.percentage,
            grade: record.grade?.letter,
            analyzedAt: record.analyzedAt
        });
        profile.sessionHistory = profile.sessionHistory.slice(0, 20);
        profile.updatedAt = new Date().toISOString();

        all[teacherId] = profile;
        writeJson(PROFILES_FILE, all);
    }

    static _updateClassLedger(teacherId, className, topic, record) {
        const all = readJson(LEDGER_FILE, {});
        const key = `${teacherId}_${className}`;

        if (!all[key]) {
            all[key] = {
                teacherId,
                className,
                lectureHistory: []
            };
        }

        all[key].lectureHistory.unshift({
            sessionId: record.sessionId,
            topic,
            level: record.level,
            conceptsCovered: record.coverageGaps?.conceptsCovered || [],
            conceptsMissed: (record.coverageGaps?.conceptsMissed || []).map(c => c.concept || c),
            prerequisitesMentioned: record.coverageGaps?.prerequisitesMentioned || [],
            percentage: record.percentage,
            durationSec: record.durationSec,
            date: record.analyzedAt
        });

        // Keep last 50 entries per class
        all[key].lectureHistory = all[key].lectureHistory.slice(0, 50);
        writeJson(LEDGER_FILE, all);
    }

    // ─── Public Read APIs ──────────────────────────────────────────────────────

    static getTeacherProfile(teacherId) {
        const all = readJson(PROFILES_FILE, {});
        return all[teacherId] || null;
    }

    static getSession(sessionId) {
        const all = readJson(SESSIONS_FILE, {});
        return all[sessionId] || null;
    }

    static getClassLedger(teacherId, className = null) {
        const all = readJson(LEDGER_FILE, {});
        if (className) {
            return all[`${teacherId}_${className}`] || null;
        }
        // All classes for this teacher
        return Object.values(all).filter(c => c.teacherId === teacherId);
    }

    static getTeacherSessions(teacherId, limit = 10) {
        const all = readJson(SESSIONS_FILE, {});
        return Object.values(all)
            .filter(s => s.teacherId === teacherId)
            .sort((a, b) => new Date(b.analyzedAt) - new Date(a.analyzedAt))
            .slice(0, limit);
    }

    static getDimensionDefinitions() {
        return SCORING_DIMENSIONS;
    }

    /**
     * Synthesizes assessment questions directly from lecture topics & coverage analysis.
     */
    static async generateQuizQuestions({ topic, className, mode = 'covered', concepts = [], transcript = '', count = 5, difficulty = 'Medium' }) {
        const prompt = `You are an elite computer science professor preparing an assessment for class "${className}" on the topic "${topic}".
Mode: ${mode === 'missed' ? 'Reinforcement quiz focusing on MISSED/GAP concepts' : 'Comprehension quiz on concepts TAUGHT in class'}.
Target Concepts: ${concepts.length > 0 ? concepts.join(', ') : topic}.
Difficulty: ${difficulty}.
Total Questions: ${count}.

Generate a rigorous, high-quality assessment test in JSON format.
Each question must test conceptual understanding, dry-run state traces, or edge cases.

Return ONLY a JSON array of objects with the exact shape:
[
  {
    "id": 1,
    "question": "What is ...",
    "options": ["Option A", "Option B", "Option C", "Option D"],
    "correctAnswer": "Option A",
    "explanation": "Why Option A is correct..."
  }
]`;

        try {
            const raw = await EcoSyncEngine.callLlm(prompt, 2000, 0.4);
            const parsed = EcoSyncEngine.cleanAndParseJson(raw);
            if (Array.isArray(parsed) && parsed.length > 0) {
                return parsed.map((q, idx) => ({
                    id: idx + 1,
                    question: q.question || `Question ${idx + 1} on ${topic}`,
                    options: Array.isArray(q.options) && q.options.length >= 2 ? q.options : ['True', 'False', 'Neither', 'Both'],
                    correctAnswer: q.correctAnswer || (q.options ? q.options[0] : 'True'),
                    explanation: q.explanation || 'Based on core algorithmic principles.'
                }));
            }
        } catch (err) {
            console.warn('[TeacherDepthEngine] LLM question generation failed, using curated fallback:', err.message);
        }

        // Deterministic Fallback generator
        return Array.from({ length: count }, (_, i) => ({
            id: i + 1,
            question: `${mode === 'missed' ? '[Reinforcement Gap] ' : ''}Regarding ${concepts[i % concepts.length] || topic}: What is the primary invariant condition guaranteed during execution?`,
            options: [
                `Maintains correct pointer / state invariant for ${concepts[i % concepts.length] || topic}`,
                `Reverses structure order unconditionally without boundary checks`,
                `Causes undefined memory leakage in runtime heap allocation`,
                `Executes with non-deterministic state degradation`
            ],
            correctAnswer: `Maintains correct pointer / state invariant for ${concepts[i % concepts.length] || topic}`,
            explanation: `Ensuring state invariant preservation is critical for robust execution of ${concepts[i % concepts.length] || topic}.`
        }));
    }

}

ensureDir();
module.exports = TeacherDepthEngine;

