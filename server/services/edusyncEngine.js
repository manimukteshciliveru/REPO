/**
 * server/services/edusyncEngine.js
 *
 * Core Personalized AI Tutor Engine for EduSync.
 * Features:
 *  1. Domain-Adaptive Curriculum Synthesizer (Anatomy/Science Diagrams+Notes vs Pure Coding Snippets vs Visual CS Architectures)
 *  2. Grounded Student Material & Study Plan Integration
 *  3. Mandatory Pre-Call PII Scrubbing (scrubPii / unscrubText) + LlmGateway Circuit Breakers + Prometheus Metrics
 *  4. Variant-Keyed In-Memory LRU + Warm Async Disk Cache (isolated per topic, language, level, questionCount, domain; bypassed for custom materials)
 *  5. Conversational AI Teacher Narration + Live Mid-Speech Interruption (Barge-In) Doubt Resolver (Markdown + Spoken TTS answer)
 *  6. Domain-Aware Misconception Forensics & Adaptive Multi-Method Re-Explanation
 */

'use strict';

const EduSyncStorage = require('./edusyncStorage');
const EduSyncKnowledgeGraph = require('./edusyncKnowledgeGraph');
const EduSyncCurriculumTemplates = require('./edusyncCurriculumTemplates');
const { classifyDomainProfile } = require('./edusyncDomainProfile');
const { buildStructuredStudyPlan } = require('./edusyncMaterialExtractor');
const { scrubPii, unscrubText } = require('./privacy/scrub');
const LlmGateway = require('./llm/gateway');
const {
    llmRequestsTotal,
    llmTokensTotal,
    llmLatencySeconds,
    circuitBreakerStateGauge
} = require('../utils/metrics');

// Sub-millisecond in-memory LRU cache keyed by full variant tuple
const inMemoryCurriculumCache = new Map();
const MAX_MEM_CACHE_ENTRIES = 160;

function getMemCachedCurriculum(key) {
    if (!key) return null;
    const k = key.trim().toLowerCase();
    if (inMemoryCurriculumCache.has(k)) {
        const item = inMemoryCurriculumCache.get(k);
        inMemoryCurriculumCache.delete(k);
        inMemoryCurriculumCache.set(k, item);
        return item;
    }
    return null;
}

function setMemCachedCurriculum(key, val) {
    if (!key || !val) return;
    const k = key.trim().toLowerCase();
    if (inMemoryCurriculumCache.size >= MAX_MEM_CACHE_ENTRIES) {
        const oldestKey = inMemoryCurriculumCache.keys().next().value;
        inMemoryCurriculumCache.delete(oldestKey);
    }
    inMemoryCurriculumCache.set(k, val);
}

function clearMemCurriculumCache() {
    inMemoryCurriculumCache.clear();
}

function stripMarkdownForSpeech(text = '') {
    if (!text) return '';
    return String(text)
        .replace(/```[\s\S]*?```/g, ' Look at the snippet displayed on your board. ')
        .replace(/\$\$[\s\S]*?\$\$/g, '')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/^#+\s*/gm, '')
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/\*([^*]+)\*/g, '$1')
        .replace(/[-•]\s+/g, ' ')
        .replace(/\n+/g, ' ')
        .replace(/\s{2,}/g, ' ')
        .trim();
}

function updateCircuitBreakerGauges() {
    try {
        const stateMap = { CLOSED: 0, HALF_OPEN: 1, OPEN: 2 };
        for (const [provider, breaker] of Object.entries(LlmGateway.circuitBreakers || {})) {
            circuitBreakerStateGauge.set({ provider }, stateMap[breaker.state] ?? 0);
        }
    } catch (_) {}
}

class EduSyncEngine {
    // -------------------------------------------------------------
    // 1. INTENT ANALYZER & TOPIC EXTRACTION
    // -------------------------------------------------------------
    static extractTopicFromQuery(query = '') {
        if (!query || typeof query !== 'string') return 'Study Concept';
        const cleaned = query.trim()
            .replace(/^(can you |please |could you )?(teach me|explain me|explain|tell me)( about)?\s+/i, '')
            .replace(/^(what is|how does|why does|why do|help me understand|i want to learn)\s+/i, '')
            .replace(/\s+(from scratch|in depth|step by step|\?|\.)$/gi, '')
            .trim();

        if (cleaned.length < 2) return 'Study Concept';
        return cleaned;
    }

    static detectStudentIntent(query = '', teachMode = false, practiceMode = false, mode = null) {
        if (mode === 'practice' || mode === 'questions_based' || practiceMode) return 'practice_assessment';
        if (mode === 'content' || mode === 'chatgpt') return 'quick_concept';
        if (mode === 'live_teacher' || teachMode) return 'deep_teaching';

        const q = (query || '').toLowerCase();
        if (/(quiz|practice|test me|mcq|questions|checkup)/.test(q)) return 'practice_assessment';
        if (/(trace|dry run|step through code|simulate)/.test(q)) return 'code_trace';
        if (/(teach me|from scratch|in depth|comprehensive|classroom|syllabus)/.test(q)) return 'deep_teaching';
        if (/^(why |what is |how to )/.test(q) || q.includes('difference between')) return 'quick_concept';
        if (/(doubt|confused|stuck|dont get|don't get)/.test(q)) return 'doubt';
        return 'deep_teaching';
    }

    // -------------------------------------------------------------
    // 2. SELF-HEALING JSON REPAIR & RESCUE ENGINE
    // -------------------------------------------------------------
    static cleanAndParseJson(rawText) {
        if (!rawText || typeof rawText !== 'string') return null;

        const cleaned = rawText
            .replace(/^```json\s*/im, '')
            .replace(/^```\s*/im, '')
            .replace(/\s*```$/m, '')
            .trim();

        try {
            return JSON.parse(cleaned);
        } catch (_) {}

        const firstBrace = cleaned.indexOf('{');
        const lastBrace = cleaned.lastIndexOf('}');
        if (firstBrace !== -1 && lastBrace > firstBrace) {
            const candidate = cleaned.substring(firstBrace, lastBrace + 1);
            try {
                return JSON.parse(candidate);
            } catch (_) {
                const sanitized = candidate
                    .replace(/,\s*}/g, '}')
                    .replace(/,\s*]/g, ']');
                try {
                    return JSON.parse(sanitized);
                } catch (_) {}
            }
        }

        return this.repairTruncatedCurriculumJson(cleaned);
    }

    static extractFailedGeneration(errorObj) {
        if (!errorObj) return null;
        if (typeof errorObj.error?.failed_generation === 'string') {
            return errorObj.error.failed_generation;
        }
        if (typeof errorObj.message === 'string' && errorObj.message.includes('failed_generation')) {
            const match = errorObj.message.match(/"failed_generation":\s*"([^"]+)"/);
            if (match && match[1]) return match[1].replace(/\\n/g, '\n').replace(/\\"/g, '"');
        }
        return null;
    }

    static repairTruncatedCurriculumJson(rawText) {
        if (!rawText) return null;
        try {
            const lastStageClose = rawText.lastIndexOf('}');
            if (lastStageClose !== -1) {
                const candidate = rawText.substring(0, lastStageClose + 1) + ']}';
                const parsed = JSON.parse(candidate);
                if (parsed && (parsed.stages || parsed.topic)) return parsed;
            }
        } catch (_) {}
        return null;
    }

    // -------------------------------------------------------------
    // 3. GATEWAY-UNIFIED LLM CALLER WITH MANDATORY PII SCRUBBING
    // -------------------------------------------------------------
    static async callLlm(prompt, systemPrompt = '', options = {}) {
        const {
            maxTokens = 3200,
            temperature = 0.25,
            jsonMode = true,
            mode = 'interactive',
            skipCache = false,
            customRosterNames = []
        } = options;

        // Mandatory pre-dispatch PII redaction
        const userScrub = scrubPii(String(prompt || ''), customRosterNames);
        const sysScrub = scrubPii(String(systemPrompt || ''), customRosterNames);
        const combinedMapping = { ...(sysScrub.mapping || {}), ...(userScrub.mapping || {}) };

        const startNs = process.hrtime.bigint();
        try {
            const gwRes = await LlmGateway.executePrompt({
                prompt: userScrub.scrubbedText,
                systemPrompt: sysScrub.scrubbedText,
                mode,
                maxTokens,
                temperature,
                jsonMode,
                skipCache
            });

            const elapsedSec = Number(process.hrtime.bigint() - startNs) / 1e9;
            const tierStr = String(gwRes?.tier || 'gateway:unknown');
            const [provider = 'gateway', model = 'default'] = tierStr.split(':');

            llmRequestsTotal.inc({ provider, model, status: 'success' });
            llmLatencySeconds.observe({ provider, model }, elapsedSec);
            if (gwRes?.usage) {
                llmTokensTotal.inc({ provider, model, type: 'prompt' }, gwRes.usage.promptTokens || 0);
                llmTokensTotal.inc({ provider, model, type: 'completion' }, gwRes.usage.completionTokens || 0);
            }
            updateCircuitBreakerGauges();

            const restoredText = Object.keys(combinedMapping).length > 0
                ? unscrubText(gwRes.text, combinedMapping)
                : gwRes.text;

            return {
                text: restoredText,
                tier: tierStr,
                cached: Boolean(gwRes?.cached)
            };
        } catch (err) {
            const elapsedSec = Number(process.hrtime.bigint() - startNs) / 1e9;
            llmRequestsTotal.inc({ provider: 'gateway', model: 'cascade', status: 'fallback' });
            llmLatencySeconds.observe({ provider: 'gateway', model: 'cascade' }, elapsedSec);
            updateCircuitBreakerGauges();

            const rescued = this.extractFailedGeneration(err);
            if (rescued) {
                const parsed = this.cleanAndParseJson(rescued);
                if (parsed) {
                    const restoredRescued = Object.keys(combinedMapping).length > 0
                        ? unscrubText(JSON.stringify(parsed), combinedMapping)
                        : JSON.stringify(parsed);
                    return { text: restoredRescued, tier: 'Rescued JSON Fallback' };
                }
            }

            console.warn('[EduSyncEngine] LLM Gateway unavailable, falling back cleanly:', err.message);
            return { text: null, tier: 'Tier 6: Offline Curated Fallback' };
        }
    }

    // -------------------------------------------------------------
    // 4. MERMAID SANITIZER
    // -------------------------------------------------------------
    static sanitizeMermaid(rawCode) {
        if (!rawCode || typeof rawCode !== 'string') return '';
        let cleaned = rawCode
            .replace(/```mermaid\s*/i, '')
            .replace(/```\s*$/i, '')
            .trim();

        if (!cleaned.startsWith('graph ') && !cleaned.startsWith('flowchart ') && !cleaned.startsWith('stateDiagram') && !cleaned.startsWith('sequenceDiagram')) {
            cleaned = `flowchart TD\n${cleaned}`;
        }

        cleaned = cleaned.replace(/\[([^\]]+)\]/g, (_m, inner) => {
            const safe = inner.replace(/["']/g, '').replace(/[\n\r]+/g, '\\n');
            return `["${safe}"]`;
        });

        return cleaned;
    }

    // -------------------------------------------------------------
    // 5. DOMAIN-ADAPTIVE & MATERIAL-GROUNDED CURRICULUM GENERATOR
    // -------------------------------------------------------------
    static async generateCurriculum(topicStr, studentProfile = {}, intent = 'deep_teaching', options = {}) {
        const {
            language = 'en',
            level = 'intermediate',
            mode = 'live_teacher',
            questionCount = 5,
            materialText = '',
            studyPlan = null
        } = options;

        const canonicalTopic = this.extractTopicFromQuery(topicStr);
        const domainProfile = classifyDomainProfile(canonicalTopic, materialText);
        const hasCustomMaterial = Boolean(materialText && materialText.trim().length > 25);

        const resolvedStudyPlan = studyPlan || buildStructuredStudyPlan({
            primaryTopic: canonicalTopic,
            detectedTopics: [],
            combinedText: materialText
        });

        const variantCacheKey = `v3::${canonicalTopic}::${language}::${level}::q${questionCount}::${domainProfile.category}`;

        // Only reuse shared caches when generating general non-custom-material topics
        if (!hasCustomMaterial) {
            const matchesQuestionCount = (c) => {
                const pStage = c?.stages?.find(s => s.id === 'practice');
                const len = pStage?.content?.questions?.length || 0;
                return len >= 1 && (len === questionCount || (questionCount > 5 && len >= 3));
            };

            const memCached = getMemCachedCurriculum(variantCacheKey);
            if (memCached && Array.isArray(memCached.stages) && memCached.stages.length >= 8 && matchesQuestionCount(memCached)) {
                return {
                    curriculum: memCached,
                    domainProfile: memCached.domainProfile || domainProfile,
                    studyPlan: resolvedStudyPlan,
                    source: 'memory_cache',
                    topic: canonicalTopic
                };
            }

            const diskCached = EduSyncStorage.getCurriculumCache(variantCacheKey);
            if (diskCached && Array.isArray(diskCached.stages) && diskCached.stages.length >= 8 && matchesQuestionCount(diskCached)) {
                setMemCachedCurriculum(variantCacheKey, diskCached);
                return {
                    curriculum: diskCached,
                    domainProfile: diskCached.domainProfile || domainProfile,
                    studyPlan: resolvedStudyPlan,
                    source: 'warm_cache',
                    topic: canonicalTopic
                };
            }
        }

        // Fetch curated domain-adapted baseline first
        const curated = EduSyncCurriculumTemplates.getCurriculum(canonicalTopic, domainProfile);
        let activeCurriculum = curated;
        let sourceUsed = 'curated_offline';

        // Synthesize via LLM when keys are configured
        if (process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY || process.env.LLAMA_API_URL) {
            const desiredMcqs = Math.max(3, Math.min(10, Number(questionCount) || 5));
            const langName = language === 'en' ? 'English' : language;

            let domainDirectives = '';
            if (!domainProfile.includeCode) {
                domainDirectives = `DOMAIN RULE (${domainProfile.label}):
- This topic is NOT a programming problem. DO NOT include source code snippets, C++/Java/Python syntax, or Big-O notation.
- Generate 9 stages matching IDs: "fundamentals", "intuition", "analogy", "visual", "examples", "notes", "mistakes", "practice", "summary".
- In "fundamentals" and "notes", include crisp bullet lists in "notePoints" and "diagramLabels": [{"label":"...","role":"..."}].
- In "visual", create a clear labeled Mermaid diagram explaining parts and flow PLUS "diagramLabels" and "notePoints".
- In "mistakes", present conceptual exam traps ("wrongCode" holds Wrong Assumption text, "rightCode" holds Accurate Concept — NO computer code!).`;
            } else if (!domainProfile.includeDiagram) {
                domainDirectives = `DOMAIN RULE (${domainProfile.label}):
- Focus cleanly on programming logic, execution step traces, edge cases, and multi-language code snippets (C++, Java, Python, JavaScript, Go).
- Generate 9 stages matching IDs: "fundamentals", "intuition", "analogy", "examples", "complexity", "code", "mistakes", "practice", "summary" (do NOT include a redundant diagram stage).`;
            } else {
                domainDirectives = `DOMAIN RULE (${domainProfile.label}):
- Include BOTH a clear labeled Mermaid architecture diagram ("visual" stage with "diagramLabels") AND clean code snippets ("code" stage) + dry-run state trace.
- Generate 10 stages matching IDs: "fundamentals", "intuition", "analogy", "visual", "examples", "complexity", "code", "mistakes", "practice", "summary".`;
            }

            const materialSection = hasCustomMaterial
                ? `\nSTUDENT'S UPLOADED STUDY MATERIAL (Ground explanations, key definitions, and checkup questions directly in this text):\n"""\n${materialText.slice(0, 4500)}\n"""`
                : '';

            const systemPrompt = `You are EduSync AI Personal Tutor: warm, clear, deeply structured, and adaptable to every subject.
CRITICAL VOICE STYLE: Each stage's "voiceNarration" must sound like an engaging real teacher speaking directly to ONE student (natural sentences, zero robotic header-reading, zero Markdown tokens).
Return strict JSON: { "topic": "${canonicalTopic}", "stages": [ ... ] }`;

            const userPrompt = `Teach the topic "${canonicalTopic}" at academic level "${level}" in language "${langName}" (mode "${mode}", student style "${studentProfile.preferredMethod || 'visual'}").
${domainDirectives}
${materialSection}

Requirements:
1. Every explanation and voiceNarration MUST be in ${langName}.
2. All 5 worked examples ("examples" stage) progress from Basic -> Applied.
3. End-of-topic "practice" stage MUST contain ${desiredMcqs} diagnostic checkup MCQs, each with "question", 4 "options", "correctIndex" (0-3), "explanation", "misconceptionMap", and 3 progressive "hints".
4. Make "summary" stage crisp with goldenRules, cheatSheet, and nextTopicsToExplore.`;

            try {
                const llmRes = await this.callLlm(userPrompt, systemPrompt, {
                    maxTokens: 3800,
                    jsonMode: true,
                    mode: 'batch',
                    skipCache: hasCustomMaterial
                });
                if (llmRes && llmRes.text) {
                    const parsed = this.cleanAndParseJson(llmRes.text);
                    if (parsed && Array.isArray(parsed.stages) && parsed.stages.length >= 8) {
                        activeCurriculum = parsed;
                        sourceUsed = llmRes.tier;
                    }
                }
            } catch (err) {
                console.warn('[EduSyncEngine] Falling back to curated curriculum:', err.message);
            }
        }

        // Normalize stages safely without leaking CS jargon into non-coding domains
        activeCurriculum = this.normalizeCurriculumStages(activeCurriculum, {
            canonicalTopic,
            domainProfile,
            questionCount,
            curatedFallback: curated
        });

        activeCurriculum.domainProfile = domainProfile;
        activeCurriculum.studyPlan = resolvedStudyPlan;

        if (!hasCustomMaterial) {
            setMemCachedCurriculum(variantCacheKey, activeCurriculum);
            await EduSyncStorage.saveCurriculumCache(variantCacheKey, activeCurriculum);
        }

        await EduSyncStorage.appendFineTuningRecord({
            instruction: `Generate EduSync personalized curriculum for ${canonicalTopic} (${domainProfile.category})`,
            input: `Level: ${level}, Language: ${language}`,
            output: activeCurriculum
        }, Boolean(studentProfile?.fineTuningConsent));

        return {
            curriculum: activeCurriculum,
            domainProfile,
            studyPlan: resolvedStudyPlan,
            source: sourceUsed,
            topic: canonicalTopic
        };
    }

    static normalizeCurriculumStages(curriculum, { canonicalTopic, domainProfile, questionCount = 5, curatedFallback }) {
        const stages = Array.isArray(curriculum?.stages) ? curriculum.stages : (curatedFallback?.stages || []);
        const filtered = stages.filter(st => {
            if (!domainProfile.includeCode && (st.id === 'code' || st.id === 'complexity')) return false;
            if (!domainProfile.includeDiagram && st.id === 'visual') return false;
            return true;
        });

        const normalizedStages = filtered.map((st, idx) => {
            const fallbackId = domainProfile.includeCode
                ? ['fundamentals', 'intuition', 'analogy', 'visual', 'examples', 'complexity', 'code', 'mistakes', 'practice', 'summary'][idx]
                : ['fundamentals', 'intuition', 'analogy', 'visual', 'examples', 'notes', 'mistakes', 'practice', 'summary'][idx];
            const stageId = st.id || fallbackId || `stage_${idx + 1}`;
            let content = typeof st.content === 'string'
                ? st.content
                : (st.content && typeof st.content === 'object' ? JSON.parse(JSON.stringify(st.content)) : {});

            if (typeof content === 'string') {
                content = domainProfile.includeCode
                    ? { overview: content, explanation: content, blueprint: `// ${canonicalTopic}\n${content.slice(0, 220)}` }
                    : { definition: content, notePoints: [content], explanation: content };
            }

            if (stageId === 'visual' && domainProfile.includeDiagram) {
                if (!content.mermaidCode && !content.mermaid) {
                    const curatedVisual = curatedFallback?.stages?.find(s => s.id === 'visual')?.content;
                    if (curatedVisual?.mermaidCode) {
                        content.mermaidCode = curatedVisual.mermaidCode;
                        if (!content.diagramLabels && curatedVisual.diagramLabels) {
                            content.diagramLabels = curatedVisual.diagramLabels;
                        }
                    } else if (!domainProfile.includeCode) {
                        content.mermaidCode = `flowchart TD
    In["1. Primary Input / Stimulus"] --> Core["2. Core Structure (${canonicalTopic})"]
    Core --> Reg{"3. Regulation / Checkpoint"}
    Reg --> Out["4. Functional Outcome"]`;
                    } else {
                        content.mermaidCode = `graph TD
    In["Input: ${canonicalTopic}"] --> Val{"Validate Preconditions"}
    Val -- Valid --> Exec["Core Execution Step"]
    Exec --> Out["Committed Output"]`;
                    }
                }
                if (content.mermaidCode) {
                    content.mermaidCode = this.sanitizeMermaid(content.mermaidCode);
                } else if (content.mermaid) {
                    content.mermaidCode = this.sanitizeMermaid(content.mermaid);
                }
            }

            // Ensure requested questionCount on practice stage
            if (stageId === 'practice') {
                let qs = Array.isArray(content.questions) ? [...content.questions] : [];
                const fallbackQs = curatedFallback?.stages?.find(s => s.id === 'practice')?.content?.questions || [];
                while (qs.length < Math.min(questionCount, fallbackQs.length)) {
                    qs.push(fallbackQs[qs.length]);
                }
                if (questionCount > 0 && qs.length > questionCount) {
                    qs = qs.slice(0, questionCount);
                }
                content.questions = qs;
            }

            return {
                ...st,
                id: stageId,
                stageNumber: idx + 1,
                title: st.title || `Step ${idx + 1}: ${canonicalTopic}`,
                pedagogy: st.pedagogy || (domainProfile.includeCode ? 'Applied Mastery' : 'Guided Tutor Study'),
                voiceNarration: stripMarkdownForSpeech(
                    st.voiceNarration ||
                    st.voice_narration ||
                    `Let us walk through ${st.title || canonicalTopic} together step by step.`
                ),
                content
            };
        });

        return {
            ...(curriculum || {}),
            topic: curriculum?.topic || canonicalTopic,
            domainProfile,
            stages: normalizedStages
        };
    }

    // -------------------------------------------------------------
    // 6. DOMAIN-AWARE MISCONCEPTION FORENSICS
    // -------------------------------------------------------------
    static async diagnoseMisconception(topic, questionObj, selectedIndex, correctIndex, userId = 'guest') {
        const domainProfile = classifyDomainProfile(topic);
        const questionText = questionObj.question || '';
        const selectedOptionText = (questionObj.options && questionObj.options[selectedIndex]) || `Option ${selectedIndex}`;
        const correctOptionText = (questionObj.options && questionObj.options[correctIndex]) || `Option ${correctIndex}`;
        const mappedTrap = questionObj.misconceptionMap?.[selectedIndex] || null;

        let detectedMisconception = mappedTrap || `Confusing core mechanism of ${topic}.`;
        let reTeachingAdvice = domainProfile.includeCode
            ? `Good try — choosing "${selectedOptionText}" misses the boundary rule here. Focus on why "${correctOptionText}" preserves clean execution across inputs.`
            : `Great attempt — "${selectedOptionText}" is a really common mix-up in ${topic}. Remember how "${correctOptionText}" fits the main cause-and-effect path instead!`;

        if (process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY || process.env.LLAMA_API_URL) {
            const prompt = `Student studying ${topic} (${domainProfile.label}) missed a checkup question.
Question: "${questionText}"
Chosen Wrong Option: "${selectedOptionText}"
Correct Answer: "${correctOptionText}"
Identify:
1. Exact misconception in 1 concise sentence.
2. Warm supportive 2-sentence tutor explanation without ${domainProfile.includeCode ? 'skipping edge cases' : 'any programming/CS jargon'}.
Return JSON: { "misconception": "string", "reTeachingAdvice": "string" }`;

            try {
                const res = await this.callLlm(prompt, 'You are an encouraging, crystal-clear personal AI tutor.', { maxTokens: 350, jsonMode: true });
                if (res && res.text) {
                    const parsed = this.cleanAndParseJson(res.text);
                    if (parsed?.misconception) detectedMisconception = parsed.misconception;
                    if (parsed?.reTeachingAdvice) reTeachingAdvice = parsed.reTeachingAdvice;
                }
            } catch (_) {}
        }

        await EduSyncStorage.recordMisconception(userId, topic, detectedMisconception, {
            question: questionText,
            selected: selectedOptionText,
            correct: correctOptionText
        });

        return {
            topic,
            misconception: detectedMisconception,
            reTeachingAdvice,
            correctAnswer: correctOptionText,
            explanation: questionObj.explanation || reTeachingAdvice
        };
    }

    // -------------------------------------------------------------
    // 7. LIVE INTERACTIVE DOUBT & BARGE-IN INTERRUPT RESOLVER
    // -------------------------------------------------------------
    static async resolveLiveDoubt(session, doubtText, currentStageIndex = 0, studentProfile = null, options = {}) {
        const topic = session?.topic || 'Concept Study';
        const materialText = session?.materialText || '';
        const domainProfile = session?.domainProfile || classifyDomainProfile(topic, materialText);
        const currentStage = session?.curriculum?.stages?.[currentStageIndex] || {};
        const stageTitle = currentStage.title || 'Current Section';
        const mode = options.mode || session?.mode || 'live_teacher';
        const interruptedDuringSpeech = Boolean(options.interrupted);

        const profile = studentProfile || EduSyncStorage.getProfile(session?.userId || 'guest');
        const gaps = profile?.prerequisiteGaps || profile?.weaknesses || [];
        const dLower = (doubtText || '').toLowerCase();

        // Rich domain-authentic deterministic offline fallback
        let answer = '';
        let llmSpokenAnswer = '';
        if (!domainProfile.includeCode && (dLower.includes('heart') || topic.toLowerCase().includes('heart') || dLower.includes('ventricle') || dLower.includes('atrium') || dLower.includes('valve'))) {
            answer = `### Heart Question Clarification: "${doubtText}"

Let us zoom directly into the cardiac structure:
- **Four Chambers:** The upper **Atria** receive blood; the thicker lower **Ventricles** pump blood outward.
- **Why Left Ventricle Is Thickest:** It generates high systemic pressure (~120 mmHg) to reach your entire body, whereas the Right Ventricle pumps softly just to the nearby lungs.
- **Artery vs Vein Rule:** Remember **"A = Away"** (Arteries leave the heart), **"V = Visits"** (Veins return to the heart). The Pulmonary Artery is the one artery carrying O2-poor blood (away from RV to lungs).
- **One-Way Valves:** Tricuspid (Right, 3 flaps) and Bicuspid/Mitral (Left, 2 flaps) snap shut to prevent backflow — producing the **"lub-dub"** sounds.`;
        } else if (!domainProfile.includeCode) {
            answer = `### Clarifying "${doubtText}" (${topic})

Let us look at **${topic}** right at **${stageTitle}**:
1. **Direct Answer:** Focus on what connects each part in the labeled flow diagram — inputs arrive cleanly, pass through regulatory checkpoints, and drive the next outcome.
2. **Note Point to Remember:** Pair every named term with *where it sits* and *what job it performs*.
3. **Quick Check:** Can you trace the step right before and right after this point aloud in one sentence?`;
        } else {
            answer = `### Clarifying "${doubtText}" (${topic})

Regarding **${topic}** during **${stageTitle}**:
1. **Core Logic:** Verify preconditions first at every boundary so invariants stay valid throughout iteration or recursion.
2. **Step-by-Step Dry Run:** Walk through one small 2- or 3-element input by hand to see how pointers or variables shift.
3. **Practical Tip:** Isolate edge cases (empty or 1-element inputs) before running the main loop.`;
        }

        if (process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY || process.env.LLAMA_API_URL) {
            const groundingNote = materialText
                ? `\nReference excerpt from student's own uploaded notes:\n"""\n${materialText.slice(0, 1500)}\n"""`
                : '';

            const domainInstruction = !domainProfile.includeCode
                ? `CRITICAL: ${topic} is a ${domainProfile.label} topic. Do NOT write programming code or computer science analogies. Use clean labeled breakdowns, study bullet points, and everyday language.`
                : domainProfile.includeDiagram
                    ? `Include clear explanation, working code if helpful, and a compact Mermaid diagram where structure helps.`
                    : `Include concise execution logic and a minimal working code snippet if helpful — no unnecessary flowcharts.`;

            let systemInstruction = 'You are an encouraging, crystal-clear personal AI tutor.';
            let prompt = '';
            let maxTokens = 1100;

            if (mode === 'chatgpt' || mode === 'content') {
                systemInstruction = 'You are EduSync GPT Tutor Mode: give structured, crystal-clear explanations with scannable headings, note points, and domain-appropriate examples.';
                prompt = `Student asked about "${topic}" (${stageTitle}): "${doubtText}"
Domain: ${domainProfile.label}
Known Struggles: [${gaps.slice(0, 3).join(', ') || 'None'}]
${domainInstruction}${groundingNote}
Return strict JSON: { "answer": "well-formatted Markdown response", "spokenAnswer": "natural 2-3 sentence conversational spoken answer without markdown symbols" }`;
            } else if (mode === 'practice') {
                systemInstruction = 'You are an interactive Socratic tutor guiding active recall cleanly.';
                prompt = `Student solving checkup questions on "${topic}" asked: "${doubtText}".
${domainInstruction}${groundingNote}
Give a helpful hint that guides reasoning without flatly spoiling all future questions, then invite them to try.
Return JSON: { "answer": "string", "spokenAnswer": "concise warm 2-sentence voice reply" }`;
                maxTokens = 800;
            } else {
                systemInstruction = 'You are EduSync AI Live Teacher speaking directly with a student in real time.';
                prompt = `Student ${interruptedDuringSpeech ? 'interrupted your lesson mid-sentence' : 'asked'} during stage "${stageTitle}" of "${topic}":
"${doubtText}"
${domainInstruction}${groundingNote}
Answer warmly like a great teacher pausing at the board: directly answer their question first, clarify the key point, and offer a gentle bridge back to the lesson.
Return JSON: { "answer": "structured Markdown note response", "spokenAnswer": "natural warm 2-3 sentence spoken answer ready for TTS" }`;
            }

            try {
                const res = await this.callLlm(prompt, systemInstruction, { maxTokens, jsonMode: true });
                if (res && res.text) {
                    const parsed = this.cleanAndParseJson(res.text);
                    if (parsed?.answer) answer = parsed.answer;
                    if (parsed?.spokenAnswer) {
                        llmSpokenAnswer = stripMarkdownForSpeech(parsed.spokenAnswer);
                    }
                }
            } catch (_) {}
        }

        const spokenAnswer = llmSpokenAnswer || stripMarkdownForSpeech(answer).slice(0, 420);

        if (session?.id) {
            await EduSyncStorage.appendDoubt(session.id, {
                doubt: doubtText,
                stageIndex: currentStageIndex,
                stageTitle,
                answer,
                spokenAnswer,
                interrupted: interruptedDuringSpeech,
                mode
            });
        }

        return {
            doubt: doubtText,
            answer,
            spokenAnswer,
            stageTitle,
            mode,
            interrupted: interruptedDuringSpeech,
            timestamp: new Date().toISOString()
        };
    }

    // -------------------------------------------------------------
    // 8. MULTI-METHOD ADAPTIVE RE-EXPLANATION ENGINE
    // -------------------------------------------------------------
    static async reExplainStage({ topic, stage, method = 'simple', language = 'en', studentProfile = {} }) {
        const domainProfile = classifyDomainProfile(topic);
        const stageTitle = stage?.title || 'Current Concept';
        const existingNarration = stage?.voiceNarration || '';

        if (method === 'same') {
            return {
                method: 'same',
                methodLabel: 'Replay Narration',
                title: `Replay: ${stageTitle}`,
                explanation: existingNarration,
                voiceNarration: existingNarration,
                takeaway: `Reviewing ${stageTitle}.`
            };
        }

        const methodMeta = {
            simple: {
                label: 'Simple Everyday Language',
                prompt: `Explain "${topic}" (${stageTitle}) clearly in everyday words as if helping a curious high-school student.`
            },
            analogy: {
                label: 'Physical Real-World Analogy',
                prompt: `Create a memorable real-world analogy for "${topic}" (${stageTitle}) with explicit 1-to-1 part mapping.`
            },
            visual: {
                label: 'Labeled Visual Breakdown',
                prompt: `Describe "${topic}" (${stageTitle}) visually with clear spatial parts, labels, and directional steps.`
            },
            example: {
                label: 'Step-by-Step Worked Example',
                prompt: `Walk through one concrete step-by-step worked example for "${topic}" (${stageTitle}).`
            }
        };

        const target = methodMeta[method] || methodMeta.simple;

        let explanation = domainProfile.includeCode
            ? `Think of ${topic} in small connected steps: set clean initial boundaries, apply one predictable transition at a time, and inspect the result on a tiny 3-item example.`
            : `Think of ${topic} like a labeled flow map: focus on what enters first, what each named part changes in the middle, and how the final outcome stays balanced.`;
        let voiceNarration = stripMarkdownForSpeech(explanation);
        let takeaway = `Break ${topic} into Entry -> Mechanism -> Outcome.`;

        if (process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY || process.env.LLAMA_API_URL) {
            const gaps = studentProfile?.prerequisiteGaps || studentProfile?.weaknesses || [];
            const systemPrompt = `You are EduSync AI Personal Tutor. Student clicked "I'm Confused" on "${topic}" (${stageTitle}) and asked for: "${target.label}". Language: ${language}.
${domainProfile.includeCode ? '' : 'CRITICAL: Do NOT include programming code, Big-O, or CS metaphors. Use domain-authentic analogies and plain labeled steps.'}
${gaps.length > 0 ? `Bridge prerequisite gaps cleanly: ${gaps.slice(0, 3).join(', ')}.` : ''}
Return JSON: { "title": "string", "explanation": "2 clear paragraphs", "voiceNarration": "natural warm TTS sentences", "takeaway": "1 crisp takeaway sentence" }`;

            try {
                const res = await this.callLlm(target.prompt, systemPrompt, { maxTokens: 600, jsonMode: true });
                if (res && res.text) {
                    const parsed = this.cleanAndParseJson(res.text);
                    if (parsed?.explanation) explanation = parsed.explanation;
                    if (parsed?.voiceNarration) voiceNarration = stripMarkdownForSpeech(parsed.voiceNarration);
                    if (parsed?.takeaway) takeaway = parsed.takeaway;
                }
            } catch (_) {}
        }

        return {
            method,
            methodLabel: target.label,
            title: `${target.label}: ${stageTitle}`,
            explanation,
            voiceNarration,
            takeaway,
            timestamp: new Date().toISOString()
        };
    }

    // -------------------------------------------------------------
    // 9. TEACHER PEDAGOGICAL COACHING
    // -------------------------------------------------------------
    static async generateTeacherCoaching({ topic = null }) {
        let StudentIntelligenceEngine = null;
        try {
            StudentIntelligenceEngine = require('./studentIntelligenceEngine');
        } catch (_) {}

        const analytics = StudentIntelligenceEngine
            ? StudentIntelligenceEngine.getClassAnalyticsSummary()
            : { totalStudents: 0, strugglingConcepts: [], classMasteryHeatmap: [] };

        const targetTopic = topic || (analytics.strugglingConcepts[0]?.concept || 'Core Study Concepts');
        const struggleData = analytics.strugglingConcepts.find(c => c.concept.toLowerCase() === targetTopic.toLowerCase()) || {
            concept: targetTopic,
            struggleRate: '30% of learners',
            recommendation: 'Anchor core mechanism with labeled visual walkthrough before quiz checkups.'
        };

        let pedagogicalGuide = {
            topic: targetTopic,
            classStruggleRate: struggleData.struggleRate,
            rootCauseDiagnosis: `Students frequently memorize isolated labels in ${targetTopic} without connecting sequential cause-and-effect relationships.`,
            tenMinuteRemediationPlan: [
                { step: '01-03 min', title: 'Everyday Mental Picture', action: 'Introduce a familiar physical comparison before formal terms.' },
                { step: '03-07 min', title: 'Labeled Flow Walkthrough', action: 'Trace inputs through every intermediate stage together.' },
                { step: '07-10 min', title: '3-Question Checkup', action: 'Confirm retention immediately with 3 diagnostic MCQs.' }
            ],
            suggestedAnalogies: ['Step-by-step relay station', 'Labeled blueprint flow'],
            keyPrerequisiteToReview: `Foundations of ${targetTopic}`
        };

        if (process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY) {
            const systemPrompt = `Return strict JSON: { "topic": "string", "classStruggleRate": "string", "rootCauseDiagnosis": "string", "tenMinuteRemediationPlan": [{ "step": "string", "title": "string", "action": "string" }], "suggestedAnalogies": ["string"], "keyPrerequisiteToReview": "string" }`;
            const userPrompt = `Generate a concise 10-minute coaching remediation plan for topic "${targetTopic}" (${analytics.totalStudents} students, struggle rate ${struggleData.struggleRate}).`;
            try {
                const res = await this.callLlm(userPrompt, systemPrompt, { maxTokens: 700, jsonMode: true });
                const parsed = this.cleanAndParseJson(res?.text);
                if (parsed?.tenMinuteRemediationPlan) pedagogicalGuide = parsed;
            } catch (_) {}
        }

        return {
            success: true,
            analytics,
            coaching: pedagogicalGuide
        };
    }
}

EduSyncEngine.clearMemCurriculumCache = clearMemCurriculumCache;

module.exports = EduSyncEngine;
