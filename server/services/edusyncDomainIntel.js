/**
 * server/services/edusyncDomainIntel.js
 *
 * Dynamic Domain-Independent Subject, Intent & Teaching Strategy Identifier.
 * Does NOT lock EduSync to hardcoded subject templates:
 *  - Dynamically analyzes ANY domain across STEM, Medicine, Humanities, Business, Art, Engineering, etc.
 *  - Skips duplicate LLM classification on contextual follow-up queries to minimize latency & tokens.
 *  - Recommends the optimal visualization modality (chart, algo stepper, mermaid, svg/diagram, math derivation, code, or none).
 */

'use strict';

const LlmGateway = require('./llm/gateway');
const { scrubPii } = require('./privacy/scrub');

const domainCache = new Map();
const MAX_CACHE = 250;
const CACHE_TTL_MS = 30 * 60 * 1000;

function detectExplicitLevel(query = '') {
    const q = String(query).toLowerCase();
    if (/(beginner|eli5|like i am 5|like a beginner|basic|simple words|no jargon|scratch)/.test(q)) return 'beginner';
    if (/(expert|research|theorem|rigorous|phd|formal proof|mathematical foundation)/.test(q)) return 'expert';
    if (/(advanced|deep dive|in-depth|production|edge case|derivation)/.test(q)) return 'advanced';
    if (/(intermediate|standard|examples)/.test(q)) return 'intermediate';
    return null;
}

function isContextualFollowUp(query = '', previousContext = null) {
    if (!previousContext || !previousContext.topic) return false;
    const q = String(query || '').trim().toLowerCase();
    if (!q || q.length > 140) return false;

    const pronounsOrEllipsis = /\b(it|this|that|they|them|those|these|the above|same|previous|step|operation|operations|queues?|stack|part|second law|derivation)\b/.test(q);
    const followUpPrefixes = /^(give me|show me|what about|how about|why does|why is|can you|explain (the |its |this |that )?(example|code|derivation|queue|formula|steps|difference|simpler|simply|beginner|advanced)|simplify|more examples|another example|practice|test me|compare)/i;

    // Very short contextual refinements with clear existing context
    if (followUpPrefixes.test(q)) return true;
    if (q.split(/\s+/).length <= 7 && pronounsOrEllipsis) return true;
    return false;
}

function heuristicFallbackAnalysis(query = '', options = {}) {
    const q = String(query || '').trim();
    const ql = q.toLowerCase();
    const explicitLevel = detectExplicitLevel(q) || options.level || 'intermediate';

    let domain = 'General Academic Study';
    let subject = 'Interdisciplinary Concepts';
    let visualStrategy = { needed: true, type: 'mermaid', reason: 'Visual structure reinforces relationships' };
    let includeMath = false;
    let includeCode = false;
    let needsRetrieval = false;

    if (/(sort|quicksort|mergesort|recursion|bfs|dfs|linked list|tree|graph|algorithm|programming|python|java|c\+\+|javascript|sql|database|cyber|network|tcp|udp|os |operating system|api|react|compiler)/.test(ql)) {
        domain = 'Computer Science & Engineering';
        subject = /(cyber|security|attack|phishing|malware|ddos)/.test(ql) ? 'Cybersecurity' : /(network|tcp|udp|http|dns)/.test(ql) ? 'Computer Networks' : 'Software & Algorithms';
        includeCode = !/(cyber|attack|phishing|osi model)/.test(ql);
        if (/(sort|recursion|binary search|bfs|dfs|queue|stack|dp)/.test(ql)) {
            visualStrategy = { needed: true, type: 'algo_steps', reason: 'Interactive step execution reveals algorithmic state transitions cleanly' };
        } else {
            visualStrategy = { needed: true, type: 'mermaid', reason: 'Structural flow / packet / ER architecture clarifies system flow' };
        }
    } else if (/(linear regression|logistic|neural|gradient|probability|distribution|bayes|statistics|variance|calculus|integral|derivative|matrix|algebra|equation)/.test(ql)) {
        domain = 'Mathematics, Statistics & AI';
        subject = /(regression|neural|gradient|machine learning)/.test(ql) ? 'Machine Learning & Statistics' : 'Applied Mathematics';
        includeMath = true;
        includeCode = /(python|regression|neural|ml)/.test(ql);
        visualStrategy = { needed: true, type: 'chart', reason: 'Plotted curve/distribution illustrates quantitative relationships accurately' };
    } else if (/(physics|newton|force|motion|velocity|thermodynamics|optics|quantum|circuit|voltage|ohm|resistor|capacitor|waveform)/.test(ql)) {
        domain = /(circuit|voltage|ohm|resistor|capacitor)/.test(ql) ? 'Electrical & Electronics Engineering' : 'Physics';
        subject = domain;
        includeMath = true;
        visualStrategy = { needed: true, type: 'chart', reason: 'Quantitative relationship graph / force pathway aids intuition' };
        needsRetrieval = true;
    } else if (/(biology|heart|cardiac|photosynthesis|cell|dna|rna|respiration|enzyme|chemistry|bond|molecule|reaction|periodic|acid|organic)/.test(ql)) {
        domain = /(chemistry|bond|molecule|reaction|acid|organic)/.test(ql) ? 'Chemistry' : 'Biology & Life Sciences';
        subject = domain;
        includeMath = /(reaction|pH|stoichiometry|thermochemistry)/.test(ql);
        visualStrategy = { needed: true, type: 'mermaid', reason: 'Labeled process diagram illustrates stages, inputs, and structures cleanly' };
        needsRetrieval = true;
    } else if (/(economics|supply|demand|gdp|inflation|market|elasticity|finance|management|history|world war|treaty|constitution|law|psychology|philosophy)/.test(ql)) {
        domain = /(economics|supply|demand|inflation|gdp|finance)/.test(ql) ? 'Economics & Business' : 'Humanities & Social Sciences';
        subject = domain;
        visualStrategy = /(supply|demand|gdp|inflation|elasticity)/.test(ql)
            ? { needed: true, type: 'chart', reason: 'Curve / comparative trend clarifies economic equilibrium' }
            : { needed: true, type: 'mermaid', reason: 'Timeline or cause-and-effect map clarifies relationships' };
        needsRetrieval = true;
    }

    const topicClean = q
        .replace(/^(can you |please |could you )?(explain|teach me|what is|what are|how does|tell me about)\s+/i, '')
        .replace(/\s+(like i am a beginner|from scratch|with derivation|with example|in depth|\?|\.)$/gi, '')
        .trim() || q || 'Concept Study';

    return {
        domain,
        subject,
        topic: topicClean,
        specificConcept: topicClean,
        intent: /(example|problem|solve|debug)/.test(ql)
            ? 'worked_example'
            : /(quiz|practice|test|question)/.test(ql)
                ? 'practice_request'
                : /(compare|difference|vs)/.test(ql)
                    ? 'comparison'
                    : 'conceptual_understanding',
        explanationLevel: explicitLevel,
        visualStrategy,
        includeMath,
        includeCode,
        needsRetrieval,
        teachingApproach: [
            'clear_core_intuition',
            ...(includeMath ? ['mathematical_formulation'] : []),
            ...(visualStrategy.needed ? [visualStrategy.type] : []),
            ...(includeCode ? ['clean_code_example'] : []),
            'real_world_applications'
        ],
        offerPractice: true,
        source: 'heuristic_fallback'
    };
}

/**
 * Dynamically identifies subject domain, concept, intent, explanation depth,
 * visual modality, and retrieval need across any field of study.
 */
async function analyzeQuery(query = '', options = {}) {
    const cleanQuery = String(query || '').trim();
    const {
        previousContext = null,
        level = null,
        hasMaterial = false
    } = options;

    if (!cleanQuery) {
        return heuristicFallbackAnalysis('Core Study Concept', options);
    }

    // 1. Context-aware short-circuit for follow-ups (eliminates redundant LLM call)
    if (isContextualFollowUp(cleanQuery, previousContext)) {
        const levelOverride = detectExplicitLevel(cleanQuery);
        const ql = cleanQuery.toLowerCase();
        return {
            ...previousContext,
            intent: /(example|scenario|case)/.test(ql)
                ? 'worked_example'
                : /(derivation|formula|prove|math|equation)/.test(ql)
                    ? 'mathematical_derivation'
                    : /(code|implement|snippet|debug)/.test(ql)
                        ? 'code_walkthrough'
                        : /(quiz|test|question|practice)/.test(ql)
                            ? 'practice_request'
                            : 'follow_up_clarification',
            explanationLevel: levelOverride || level || previousContext.explanationLevel || 'intermediate',
            includeMath: previousContext.includeMath || /(derivation|formula|equation|math)/.test(ql),
            includeCode: previousContext.includeCode || /(code|implement|python|java|c\+\+|javascript)/.test(ql),
            needsRetrieval: false,
            skippedClassification: true,
            classificationLatencyMs: 0
        };
    }

    // 2. Cache check
    const cacheKey = `${cleanQuery.toLowerCase()}::${level || ''}::${hasMaterial}`;
    const cached = domainCache.get(cacheKey);
    if (cached && (Date.now() - cached.ts) < CACHE_TTL_MS) {
        return { ...cached.data, skippedClassification: true, classificationLatencyMs: 0 };
    }

    const fallback = heuristicFallbackAnalysis(cleanQuery, { level });

    // 3. Lightweight dynamic LLM classifier (fast 8B model, tiny JSON output)
    if (process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY || process.env.LLAMA_API_URL) {
        const startMs = Date.now();
        const scrubbed = scrubPii(cleanQuery).scrubbedText;
        const sysPrompt = `You are a dynamic academic curriculum analyzer covering ALL fields (Physics, Chemistry, Biology, Math, CS, AI, Cybersecurity, Networks, Economics, History, Electronics, Literature, Medicine, etc.).
Analyze the student query and return ONLY valid JSON:
{
  "domain": "broad discipline (never force CS if not CS)",
  "subject": "specific course or field",
  "topic": "concise topic name",
  "specificConcept": "exact concept requested",
  "intent": "conceptual_understanding | problem_solving | comparison | debugging | mathematical_derivation | practice_request",
  "explanationLevel": "beginner | intermediate | advanced | expert",
  "visualStrategy": {
    "needed": true or false,
    "type": "mermaid | chart | algo_steps | none",
    "reason": "why this visual fits cleanly (or empty if none)"
  },
  "includeMath": true or false,
  "includeCode": true or false,
  "needsRetrieval": true if historical facts, scientific formulas/constants, biological mechanisms, or factual references benefit from verification else false,
  "teachingApproach": ["2 to 4 tailored pedagogical strategies suited cleanly to THIS concept"]
}
Choose "chart" ONLY for numeric functions/curves/distributions/regression/economics graphs/motion plots. Choose "algo_steps" for array sorting/recursion stack/queues/step algorithms. Choose "mermaid" for cycles, reactions, anatomy flows, network topologies, ER schemas, architectures. Choose "none" when crisp prose/tables/equations suffice.`;

        try {
            const res = await LlmGateway.executePrompt({
                prompt: `Student input: "${scrubbed}"${level ? `\nRequested level: ${level}` : ''}${hasMaterial ? '\nStudent uploaded reference material.' : ''}`,
                systemPrompt: sysPrompt,
                preferredProvider: 'groq',
                preferredModel: 'openai/gpt-oss-20b',
                temperature: 0.1,
                maxTokens: 1200,
                jsonMode: true,
                mode: 'interactive',
                timeout: 8000
            });

            if (res?.text) {
                const cleaned = res.text.replace(/^```json\s*/im, '').replace(/\s*```$/m, '').trim();
                const parsed = JSON.parse(cleaned);
                if (parsed && parsed.domain && parsed.topic) {
                    const explicitLvl = detectExplicitLevel(cleanQuery);
                    const analyzed = {
                        domain: parsed.domain,
                        subject: parsed.subject || parsed.domain,
                        topic: parsed.topic,
                        specificConcept: parsed.specificConcept || parsed.topic,
                        intent: parsed.intent || 'conceptual_understanding',
                        explanationLevel: explicitLvl || level || parsed.explanationLevel || 'intermediate',
                        visualStrategy: parsed.visualStrategy || { needed: false, type: 'none', reason: '' },
                        includeMath: Boolean(parsed.includeMath),
                        includeCode: Boolean(parsed.includeCode),
                        needsRetrieval: Boolean(parsed.needsRetrieval),
                        teachingApproach: Array.isArray(parsed.teachingApproach) ? parsed.teachingApproach : ['clear_explanation'],
                        offerPractice: true,
                        skippedClassification: false,
                        classificationLatencyMs: Date.now() - startMs,
                        source: res.tier || 'llm_dynamic'
                    };

                    if (domainCache.size >= MAX_CACHE) {
                        domainCache.delete(domainCache.keys().next().value);
                    }
                    domainCache.set(cacheKey, { ts: Date.now(), data: analyzed });
                    return analyzed;
                }
            }
        } catch (_) {}
    }

    return {
        ...fallback,
        skippedClassification: false,
        classificationLatencyMs: 0
    };
}

module.exports = {
    analyzeQuery,
    isContextualFollowUp,
    detectExplicitLevel,
    heuristicFallbackAnalysis
};
