/**
 * server/services/ecosyncEngine.js
 * 
 * Core AI Pipeline Engine for EduSync / EcoSync.
 * Implements:
 *  1. Intent Analyzer (deep_teaching, practice_assessment, quick_concept, doubt, code_trace)
 *  2. Resilient 5-Tier LLM Cascade (Groq 27B -> 120B -> 20B -> Gemini 1.5 Flash -> Ollama LLaMA -> Offline Curated)
 *  3. Self-Healing JSON Repair & Rescue Engine
 *  4. Stage Enrichment Engine & Mermaid Sanitizer
 *  5. Misconception Forensics & Re-Teaching Advice Generator
 *  6. Instant Live Doubt Interruption Resolver
 */

'use strict';

const axios = require('axios');
const Groq = require('groq-sdk');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const EcoSyncStorage = require('./ecosyncStorage');
const EcoSyncKnowledgeGraph = require('./ecosyncKnowledgeGraph');
const EcoSyncCurriculumTemplates = require('./ecosyncCurriculumTemplates');

// Sub-millisecond in-memory LRU cache for canonical blueprints (0 cost, 0 latency)
const inMemoryCurriculumCache = new Map();
const MAX_MEM_CACHE_ENTRIES = 120;

function getMemCachedCurriculum(key) {
    if (!key) return null;
    const k = key.trim().toLowerCase();
    if (inMemoryCurriculumCache.has(k)) {
        // Refresh recency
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
        // Evict oldest entry
        const oldestKey = inMemoryCurriculumCache.keys().next().value;
        inMemoryCurriculumCache.delete(oldestKey);
    }
    inMemoryCurriculumCache.set(k, val);
}

class EcoSyncEngine {
    // -------------------------------------------------------------
    // 1. INTENT ANALYZER & QUERY TOPIC EXTRACTION
    // -------------------------------------------------------------
    static extractTopicFromQuery(query = '') {
        if (!query || typeof query !== 'string') return 'Computer Science Foundations';
        let cleaned = query.trim()
            .replace(/^(can you |please )?teach me (about )?/i, '')
            .replace(/^(what is|explain|how does|why do we need|i don't understand|i dont understand) /i, '')
            .replace(/(from scratch|in depth|with code|step by step|\?|\.)$/gi, '')
            .trim();

        if (cleaned.length < 2) return 'Computer Science Foundations';
        return cleaned;
    }

    static detectStudentIntent(query = '', teachMode = false, practiceMode = false, mode = null) {
        if (mode === 'practice' || mode === 'questions_based' || practiceMode) return 'practice_assessment';
        if (mode === 'content' || mode === 'chatgpt') return 'quick_concept';
        if (mode === 'live_teacher' || teachMode) return 'deep_teaching';

        const q = (query || '').toLowerCase();

        if (q.includes('quiz') || q.includes('practice') || q.includes('test me') || q.includes('mcq') || q.includes('questions')) {
            return 'practice_assessment';
        }
        if (q.includes('trace') || q.includes('dry run') || q.includes('step through code') || q.includes('simulate')) {
            return 'code_trace';
        }
        if (q.includes('teach me') || q.includes('from scratch') || q.includes('in depth') || q.includes('comprehensive') || q.includes('classroom')) {
            return 'deep_teaching';
        }
        if (q.startsWith('why ') || q.startsWith('what is ') || q.startsWith('how to ') || q.includes('difference between')) {
            return 'quick_concept';
        }
        if (q.includes('doubt') || q.includes('confused') || q.includes('stuck') || q.includes('dont get') || q.includes("don't get")) {
            return 'doubt';
        }

        return 'deep_teaching';
    }

    // -------------------------------------------------------------
    // 2. SELF-HEALING JSON REPAIR & RESCUE ENGINE
    // -------------------------------------------------------------
    static cleanAndParseJson(rawText) {
        if (!rawText || typeof rawText !== 'string') return null;

        // Strip markdown code fences
        let cleaned = rawText
            .replace(/^```json\s*/im, '')
            .replace(/^```\s*/im, '')
            .replace(/\s*```$/m, '')
            .trim();

        // Direct parse try
        try {
            return JSON.parse(cleaned);
        } catch (_) {}

        // Extract first { ... } or [ ... ]
        const firstBrace = cleaned.indexOf('{');
        const lastBrace = cleaned.lastIndexOf('}');
        if (firstBrace !== -1 && lastBrace > firstBrace) {
            const candidate = cleaned.substring(firstBrace, lastBrace + 1);
            try {
                return JSON.parse(candidate);
            } catch (_) {
                // Remove trailing commas before closing braces/brackets
                const sanitized = candidate
                    .replace(/,\s*}/g, '}')
                    .replace(/,\s*]/g, ']');
                try {
                    return JSON.parse(sanitized);
                } catch (_) {}
            }
        }

        // Attempt truncated curriculum JSON repair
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
            // Find last closing stage brace
            const lastStageClose = rawText.lastIndexOf('}');
            if (lastStageClose !== -1) {
                // Try sealing open arrays and root object
                const prefixes = [
                    rawText.substring(0, lastStageClose + 1) + ']}',
                    rawText.substring(0, lastStageClose + 1) + ']}'
                ];
                for (const candidate of prefixes) {
                    try {
                        const parsed = JSON.parse(candidate);
                        if (parsed && (parsed.stages || parsed.topic)) return parsed;
                    } catch (_) {}
                }
            }
        } catch (_) {}
        return null;
    }

    // -------------------------------------------------------------
    // 3. RESILIENT 5-TIER LLM CASCADE
    // -------------------------------------------------------------
    static async callLlm(prompt, systemPrompt = '', options = {}) {
        const { maxTokens = 3500, temperature = 0.2, jsonMode = true } = options;

        // TIER 1: Groq 'qwen/qwen3.8-27b'
        if (process.env.GROQ_API_KEY) {
            try {
                const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
                const completion = await groq.chat.completions.create({
                    model: 'qwen/qwen3.8-27b',
                    messages: [
                        ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
                        { role: 'user', content: prompt }
                    ],
                    max_tokens: Math.min(3800, maxTokens),
                    temperature,
                    response_format: jsonMode ? { type: 'json_object' } : undefined
                });
                const res = completion.choices?.[0]?.message?.content;
                if (res) return { text: res, tier: 'Tier 1: Groq qwen3.8-27b' };
            } catch (err1) {
                console.warn('[ecosyncEngine] Tier 1 (Groq qwen3.8-27b) failed:', err1.message);
                const rescued = this.extractFailedGeneration(err1);
                if (rescued) {
                    const parsed = this.cleanAndParseJson(rescued);
                    if (parsed) return { text: JSON.stringify(parsed), tier: 'Tier 1 Rescued: Groq qwen3.8-27b' };
                }
            }

            // TIER 2: Groq 'openai/gpt-oss-120b'
            try {
                const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
                const completion = await groq.chat.completions.create({
                    model: 'openai/gpt-oss-120b',
                    messages: [
                        ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
                        { role: 'user', content: prompt }
                    ],
                    max_tokens: Math.min(3500, maxTokens),
                    temperature,
                    response_format: jsonMode ? { type: 'json_object' } : undefined
                });
                const res = completion.choices?.[0]?.message?.content;
                if (res) return { text: res, tier: 'Tier 2: Groq gpt-oss-120b' };
            } catch (err2) {
                console.warn('[ecosyncEngine] Tier 2 (Groq gpt-oss-120b) failed:', err2.message);
            }

            // TIER 3: Groq 'openai/gpt-oss-20b'
            try {
                const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
                const completion = await groq.chat.completions.create({
                    model: 'openai/gpt-oss-20b',
                    messages: [
                        ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
                        { role: 'user', content: prompt }
                    ],
                    max_tokens: Math.min(2500, maxTokens),
                    temperature,
                    response_format: jsonMode ? { type: 'json_object' } : undefined
                });
                const res = completion.choices?.[0]?.message?.content;
                if (res) return { text: res, tier: 'Tier 3: Groq gpt-oss-20b' };
            } catch (err3) {
                console.warn('[ecosyncEngine] Tier 3 (Groq gpt-oss-20b) failed:', err3.message);
            }
        }

        // TIER 4: Google Generative AI 'gemini-1.5-flash'
        if (process.env.GEMINI_API_KEY) {
            try {
                const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
                const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
                const fullPrompt = systemPrompt ? `${systemPrompt}\n\nTask:\n${prompt}` : prompt;
                const result = await model.generateContent(fullPrompt);
                const res = result.response?.text();
                if (res) return { text: res, tier: 'Tier 4: Gemini 1.5 Flash' };
            } catch (err4) {
                console.warn('[ecosyncEngine] Tier 4 (Gemini 1.5 Flash) failed:', err4.message);
            }
        }

        // TIER 5: Local LLaMA / Ollama endpoint :11434
        try {
            const ollamaUrl = process.env.LLAMA_API_URL || 'http://localhost:11434/api/generate';
            const resp = await axios.post(ollamaUrl, {
                model: 'llama3:latest',
                prompt: `${systemPrompt}\n\n${prompt}`,
                stream: false,
                format: jsonMode ? 'json' : undefined
            }, { timeout: 4000 });
            if (resp.data?.response) {
                return { text: resp.data.response, tier: 'Tier 5: Local LLaMA' };
            }
        } catch (_) {}

        // TIER 6: Deterministic Offline Fallback
        return { text: null, tier: 'Tier 6: Offline Curated Fallback' };
    }

    // -------------------------------------------------------------
    // 4. SANITIZATION & STAGE ENRICHMENT
    // -------------------------------------------------------------
    static sanitizeMermaid(rawCode) {
        if (!rawCode || typeof rawCode !== 'string') return '';
        let cleaned = rawCode
            .replace(/```mermaid\s*/i, '')
            .replace(/```\s*$/i, '')
            .trim();

        // Ensure graph header exists
        if (!cleaned.startsWith('graph ') && !cleaned.startsWith('flowchart ') && !cleaned.startsWith('stateDiagram') && !cleaned.startsWith('sequenceDiagram')) {
            cleaned = `graph LR\n${cleaned}`;
        }

        // Remove problematic characters inside labels
        cleaned = cleaned.replace(/\[([^\]]+)\]/g, (match, inner) => {
            const safe = inner.replace(/["']/g, '').replace(/[\n\r]+/g, '\\n');
            return `["${safe}"]`;
        });

        return cleaned;
    }

    // -------------------------------------------------------------
    // 5. CURRICULUM GENERATION OR RETRIEVAL
    // -------------------------------------------------------------
    static async generateCurriculum(topicStr, studentProfile = {}, intent = 'deep_teaching', options = {}) {
        const { language = 'en', level = 'intermediate', mode = 'live_teacher' } = options;
        const canonicalTopic = this.extractTopicFromQuery(topicStr);

        // 1. Check sub-millisecond in-memory cache first (0ms, 0 cost)
        const memCached = getMemCachedCurriculum(canonicalTopic);
        if (memCached && Array.isArray(memCached.stages) && memCached.stages.length >= 8) {
            return {
                curriculum: memCached,
                source: 'memory_cache',
                topic: canonicalTopic
            };
        }

        // 2. Check warm-cache on disk
        const cached = EcoSyncStorage.getCurriculumCache(canonicalTopic);
        if (cached && Array.isArray(cached.stages) && cached.stages.length >= 8) {
            setMemCachedCurriculum(canonicalTopic, cached);
            return {
                curriculum: cached,
                source: 'warm_cache',
                topic: canonicalTopic
            };
        }

        // 2. Fetch curated template
        const curated = EcoSyncCurriculumTemplates.getCurriculum(canonicalTopic);

        // 3. Attempt LLM enhancement if API is available, else use curated
        let activeCurriculum = curated;
        let sourceUsed = 'curated_offline';

        if (process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY) {
            const systemPrompt = `You are EduSync / EcoSync, an elite multimodal learning faculty modeled after W3Schools (crystal-clear syntax blueprints, parameter tables, line-by-line breakdowns), GeeksforGeeks (algorithmic rigor, dry-run state trace tables, Big-O complexity matrices), and Feynman (physical real-world analogies with 1-to-1 concept mapping).
Return a strict JSON object with:
{
  "topic": "${canonicalTopic}",
  "stages": [
    10 stages strictly matching the IDs: "fundamentals", "intuition", "analogy", "visual", "examples", "complexity", "code", "mistakes", "practice", "summary"
  ]
}`;
            const userPrompt = `Generate a 10-stage universal learning curriculum for "${canonicalTopic}" tailored for a student with preferred method "${studentProfile.preferredMethod || 'visual'}". Academic Level: ${level}. Language: ${language}. Mode: ${mode}. All titles, explanations, and voice narrations MUST be in ${language === 'en' ? 'English' : language}. Include Mermaid graph code in stage 4, 5 graduated worked examples in stage 5, 5 production code snippets (C++, Java, Python, JS, MATLAB) in stage 7, 2 wrong-vs-right gotchas in stage 8, and 5 MCQs in stage 9. In stage 9 (practice), each MCQ must include a 'hints' array with 3 progressive clues: [Tier 1 conceptual intuition prompt, Tier 2 algorithmic strategy or invariant check, Tier 3 critical boundary clue without spoiling the answer].`;

            try {
                const llmRes = await this.callLlm(userPrompt, systemPrompt, { maxTokens: 3800, jsonMode: true });
                if (llmRes && llmRes.text) {
                    const parsed = this.cleanAndParseJson(llmRes.text);
                    if (parsed && Array.isArray(parsed.stages) && parsed.stages.length >= 8) {
                        activeCurriculum = parsed;
                        sourceUsed = llmRes.tier;
                    }
                }
            } catch (err) {
                console.warn('[ecosyncEngine] LLM curriculum synthesis fell back to curated template:', err.message);
            }
        }

        // Ensure mermaid is sanitized
        if (activeCurriculum && Array.isArray(activeCurriculum.stages)) {
            const visualStage = activeCurriculum.stages.find(s => s.id === 'visual');
            if (visualStage && visualStage.content?.mermaidCode) {
                visualStage.content.mermaidCode = this.sanitizeMermaid(visualStage.content.mermaidCode);
            }
        }

        // Save to warm cache and fast in-memory cache (0ms lookup)
        setMemCachedCurriculum(canonicalTopic, activeCurriculum);
        EcoSyncStorage.saveCurriculumCache(canonicalTopic, activeCurriculum);

        // Log record to dataset
        EcoSyncStorage.appendFineTuningRecord({
            instruction: `Generate the 10-stage EduSync curriculum for: ${canonicalTopic}`,
            input: `Student learning preference: ${studentProfile.preferredMethod || 'visual'}`,
            output: activeCurriculum
        });

        return {
            curriculum: activeCurriculum,
            source: sourceUsed,
            topic: canonicalTopic
        };
    }

    // -------------------------------------------------------------
    // 6. MISCONCEPTION FORENSICS & RE-TEACHING ENGINE
    // -------------------------------------------------------------
    static async diagnoseMisconception(topic, questionObj, selectedIndex, correctIndex, userId = 'guest') {
        const questionText = questionObj.question || '';
        const selectedOptionText = (questionObj.options && questionObj.options[selectedIndex]) || `Option ${selectedIndex}`;
        const correctOptionText = (questionObj.options && questionObj.options[correctIndex]) || `Option ${correctIndex}`;
        const mappedTrap = questionObj.misconceptionMap?.[selectedIndex] || null;

        let detectedMisconception = mappedTrap || `Confusing core mechanism of ${topic} with alternate algorithmic behavior.`;
        let reTeachingAdvice = `Let us revisit this with a concrete physical analogy. When dealing with "${topic}", notice why "${correctOptionText}" preserves the invariant, whereas choosing "${selectedOptionText}" violates the underlying memory or state contract.`;

        // Attempt LLM diagnosis for deep forensics
        if (process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY) {
            const prompt = `Student made an incorrect choice on topic "${topic}".
Question: "${questionText}"
Student Selected: "${selectedOptionText}" (Index ${selectedIndex})
Correct Answer: "${correctOptionText}" (Index ${correctIndex})

Perform cognitive forensics:
1. Identify the EXACT cognitive misconception causing this mistake.
2. Provide a gentle, supportive Re-Teaching Advice Card (2-3 sentences) using an alternate mental model or analogy to permanently clear the confusion.
Return JSON: { "misconception": "string", "reTeachingAdvice": "string" }`;

            try {
                const res = await this.callLlm(prompt, 'You are an empathetic AI learning diagnostician.', { maxTokens: 400, jsonMode: true });
                if (res && res.text) {
                    const parsed = this.cleanAndParseJson(res.text);
                    if (parsed?.misconception) detectedMisconception = parsed.misconception;
                    if (parsed?.reTeachingAdvice) reTeachingAdvice = parsed.reTeachingAdvice;
                }
            } catch (_) {}
        }

        // Commit misconception to persistent cognitive memory
        EcoSyncStorage.recordMisconception(userId, topic, detectedMisconception, {
            question: questionText,
            selected: selectedOptionText,
            correct: correctOptionText
        });

        return {
            topic,
            misconception: detectedMisconception,
            reTeachingAdvice,
            correctAnswer: correctOptionText,
            explanation: questionObj.explanation || 'Review the state invariant for this operation.'
        };
    }

    // -------------------------------------------------------------
    // 7. INSTANT LIVE DOUBT INTERRUPTION RESOLUTION
    // -------------------------------------------------------------
    static async resolveLiveDoubt(session, doubtText, currentStageIndex = 0, studentProfile = null) {
        const topic = session.topic || 'Computer Science';
        const currentStage = session.curriculum?.stages?.[currentStageIndex] || {};
        const stageTitle = currentStage.title || 'Current Concept';

        const profile = studentProfile || EcoSyncStorage.getProfile(session.userId || 'guest');
        const masteryScore = profile?.overallMastery ?? 70;
        const gaps = profile?.prerequisiteGaps || profile?.weaknesses || [];
        const mastered = profile?.topicsMastered || [];
        const misconceptions = (profile?.misconceptions || []).map(m => typeof m === 'string' ? m : (m.trap || m.text || '')).filter(Boolean);

        let answer = `Regarding "${doubtText}" for ${topic} (${stageTitle}): The fundamental key is to trace execution step-by-step. In ${topic}, verify your boundary conditions first, then follow how state transitions preserve correctness.`;

        const dLower = (doubtText || '').toLowerCase();
        if (dLower.includes('why') || dLower.includes('reason') || dLower.includes('benefit')) {
            answer = `Why ${topic} is designed this way: It provides mathematical and computational guarantees so your program executes efficiently without memory leaks, unexpected bugs, or data corruption as inputs scale.`;
        } else if (dLower.includes('example') || dLower.includes('how to') || dLower.includes('show')) {
            answer = `Concrete example for ${topic}: Start with the smallest possible test case (like a 1-element input). Verify your guard conditions, and observe how each subsequent operation safely builds upon the previous state.`;
        } else if (dLower.includes('complexity') || dLower.includes('time') || dLower.includes('space') || dLower.includes('big o') || dLower.includes('big-o')) {
            answer = `Complexity analysis for ${topic}: Time complexity measures operational scaling as input size N grows, while space complexity accounts for auxiliary heap and call stack memory allocated during execution.`;
        } else if (dLower.includes('difference') || dLower.includes('versus') || dLower.includes('vs')) {
            answer = `Key distinction in ${topic}: One approach prioritizes raw runtime throughput while the other conserves memory overhead. Always balance time vs space tradeoffs for your specific hardware limits.`;
        }

        if (process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY) {
            const contextLine = `Student Background Knowledge & Telemetry:
- Overall Concept Mastery: ${masteryScore}%
- Mastered Concepts: [${mastered.slice(0, 4).join(', ') || 'Foundations'}]
- Known Prerequisite Gaps & Struggles: [${gaps.slice(0, 4).join(', ') || 'None recorded'}]
- Recurring Misconceptions: [${misconceptions.slice(0, 3).join('; ') || 'None recorded'}]
- Preferred Style: ${profile?.preferredMethod || 'visual'}`;

            const prompt = `A student in a live virtual classroom asked a doubt about "${topic}" during stage "${stageTitle}".
${contextLine}
Student's Live Doubt: "${doubtText}"

Pedagogical Directives:
1. Ground your explanation in what they already know.
2. If their doubt stems from a known prerequisite gap, bridge that gap directly.
3. Provide a direct, crystal-clear 2 to 3 sentence answer using a concise physical analogy or concrete state example.
Return JSON: { "answer": "string", "quickTip": "string" }`;

            try {
                const res = await this.callLlm(prompt, 'You are an empathetic, world-class computer science professor who adapts explanations based on the student\'s exact mastery history and prerequisite gaps.', { maxTokens: 350, jsonMode: true });
                if (res && res.text) {
                    const parsed = this.cleanAndParseJson(res.text);
                    if (parsed?.answer) answer = parsed.answer;
                }
            } catch (_) {}
        }

        // Persist doubt in session log
        EcoSyncStorage.appendDoubt(session.id, {
            doubt: doubtText,
            stageIndex: currentStageIndex,
            stageTitle,
            answer
        });

        return {
            doubt: doubtText,
            answer,
            stageTitle,
            timestamp: new Date().toISOString()
        };
    }


    // -------------------------------------------------------------
    // 8. MULTI-METHOD RE-EXPLAIN ENGINE
    // (Simple / Analogy / Visual / Worked Example / Same)
    // -------------------------------------------------------------
    static async reExplainStage({ topic, stage, method = 'simple', language = 'en', studentProfile = {} }) {
        const stageTitle = stage?.title || 'Current Concept';
        const existingNarration = stage?.voiceNarration || '';

        if (method === 'same') {
            return {
                method: 'same',
                methodLabel: 'Replay Narration',
                title: `Replay: ${stageTitle}`,
                explanation: existingNarration,
                voiceNarration: existingNarration,
                takeaway: 'Reviewing current stage fundamentals.'
            };
        }

        const methodMeta = {
            simple: {
                label: "Explain Like I'm 5 (Simple)",
                prompt: `Explain the concept "${topic}" in relation to "${stageTitle}" with ZERO technical jargon. Pretend you are explaining it to a 10-year-old child using simple everyday words, high intuition, and relatable examples.`
            },
            analogy: {
                label: 'Physical Real-World Analogy',
                prompt: `Create a vivid, tangible real-world mechanical analogy for "${topic}" in the context of "${stageTitle}". Provide a direct 1-to-1 concept mapping between the physical object and the computational mechanism.`
            },
            visual: {
                label: 'Visual & Spatial Blueprint',
                prompt: `Describe the visual architecture of "${topic}" (${stageTitle}) in concrete spatial terms. Walk through step-by-step what changes in boxes, arrows, memory blocks, or flowcharts as execution occurs.`
            },
            example: {
                label: 'Concrete Worked Step-by-Step Example',
                prompt: `Walk through a concrete, numerical/variable worked example for "${topic}" (${stageTitle}). Show the initial state, the step-by-step transformation, and the final guaranteed result.`
            }
        };

        const target = methodMeta[method] || methodMeta.simple;

        // Deterministic Fallback re-explanations
        let explanation = `Let's look at ${topic} (${stageTitle}) from another perspective. Every component acts as a reliable building block that connects input state to output state safely.`;
        let voiceNarration = `Let me explain this differently. Think of ${topic} as a sequence where each step guarantees that everything stays connected and organized.`;
        let takeaway = `Key takeaway: In ${topic}, the invariant is preserved across every step.`;

        if (method === 'simple') {
            explanation = `Think of ${topic} like assembling Lego bricks. Instead of worrying about the whole giant castle at once, you focus strictly on how two individual pieces connect together. In ${topic}, once you understand how the fundamental piece connects, you can build up to any size!`;
            voiceNarration = `Think of ${topic} like connecting Lego pieces. Once you know how the single base piece works, you can easily snap together the rest.`;
            takeaway = `Master the single base piece, and the whole system follows!`;
        } else if (method === 'analogy') {
            explanation = `Consider an assembly line where each station has a specific checklist. In ${topic}, a task enters station A, gets inspected and transformed according to defined rules, and moves to station B only when all invariant checks pass.`;
            voiceNarration = `Imagine an automated assembly line station. Each item is verified before moving to the next stage, guaranteeing zero defects.`;
            takeaway = `Step-by-step verification prevents errors from propagating downstream.`;
        } else if (method === 'visual') {
            explanation = `Picture ${topic} visually as three distinct zones: on the left sits your Input State, in the center is the Transformation Pipeline with guard rails, and on the right is your Verified Output. Notice how the guard rails keep data within bounds.`;
            voiceNarration = `Visually imagine an input zone on the left, a guided pipeline in the center, and a clean output state on the right.`;
            takeaway = `Visual Invariant: State flows cleanly through guided boundaries.`;
        } else if (method === 'example') {
            explanation = `Step-by-Step Walkthrough for ${topic}: Given initial input parameters [A = 10, B = 20]. Step 1: Precondition check verifies inputs are within valid bounds. Step 2: Core logic executes the state transition. Step 3: Result is committed and returned. Total operations: bounded and verified.`;
            voiceNarration = `Let us trace a worked example for ${topic}. With inputs 10 and 20, we verify our guards, apply our transformation, and commit the verified result.`;
            takeaway = `Concrete tracing proves correctness from initial state to final output.`;
        }

        // Call LLM if available
        if (process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY) {
            const gaps = studentProfile?.prerequisiteGaps || studentProfile?.weaknesses || [];
            const gapsNote = gaps.length > 0 ? ` Note: The student has prerequisite gaps in [${gaps.slice(0, 3).join(', ')}]; ensure your re-explanation bridges these foundational gaps first.` : '';
            const systemPrompt = `You are EduSync AI, an adaptive multimodal teacher. The student requested an adaptive re-explanation of "${topic}" (${stageTitle}) using the method: "${target.label}". Language: ${language}.${gapsNote}
Provide a fresh, natural, highly engaging pedagogical re-explanation tailored to overcome their learning hurdles.
Return JSON:
{
  "title": "${target.label}",
  "explanation": "2-3 clear paragraphs",
  "voiceNarration": "natural conversational text suitable for zero-latency speech synthesis",
  "takeaway": "one key takeaway rule"
}`;

            try {
                const res = await this.callLlm(target.prompt, systemPrompt, { maxTokens: 600, jsonMode: true });
                if (res && res.text) {
                    const parsed = this.cleanAndParseJson(res.text);
                    if (parsed?.explanation) explanation = parsed.explanation;
                    if (parsed?.voiceNarration) voiceNarration = parsed.voiceNarration;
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
    // Analyzes class prerequisite gaps and generates actionable
    // 10-minute remediation lesson plans for instructors.
    // -------------------------------------------------------------
    static async generateTeacherCoaching({ teacherId, topic = null }) {
        let StudentIntelligenceEngine = null;
        try {
            StudentIntelligenceEngine = require('./studentIntelligenceEngine');
        } catch (_) {}

        const analytics = StudentIntelligenceEngine
            ? StudentIntelligenceEngine.getClassAnalyticsSummary()
            : { totalStudents: 0, strugglingConcepts: [], classMasteryHeatmap: [] };

        const targetTopic = topic || (analytics.strugglingConcepts[0]?.concept || 'Core Computer Science Concepts');
        const struggleData = analytics.strugglingConcepts.find(c => c.concept.toLowerCase() === targetTopic.toLowerCase()) || {
            concept: targetTopic,
            struggleRate: '35% of class',
            recommendation: 'Reinforce state invariants and dry runs.'
        };

        let pedagogicalGuide = {
            topic: targetTopic,
            classStruggleRate: struggleData.struggleRate || '35% of class',
            rootCauseDiagnosis: `Students are confusing reference linkage with value assignment in ${targetTopic}. They attempt to manipulate memory structures without maintaining boundary conditions.`,
            tenMinuteRemediationPlan: [
                { step: '01-03 min', title: 'Physical Box Analogy', action: 'Draw 3 boxes on whiteboard. Have students trace memory addresses before touching syntax.' },
                { step: '03-07 min', title: 'Wrong vs Right Trace', action: 'Walk through a common pointer error live and ask the class to identify the unreferenced memory block.' },
                { step: '07-10 min', title: 'One-Question Diagnostic Check', action: 'Present a 3-line pointer swap snippet and verify instant class comprehension.' }
            ],
            suggestedAnalogies: [
                'Train cars with magnetic couplers',
                'Treasure hunt clue cards in envelopes'
            ],
            keyPrerequisiteToReview: 'Memory Addresses and Stack vs Heap Pointers'
        };

        if (process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY) {
            const systemPrompt = `You are the EduSync Faculty Pedagogical Coach, an AI specialist in engineering pedagogy and cognitive learning science.
Analyze class telemetry and generate a structured teacher remediation guide.
Return JSON:
{
  "topic": "${targetTopic}",
  "classStruggleRate": "string",
  "rootCauseDiagnosis": "string explaining why students struggle based on prerequisite gaps",
  "tenMinuteRemediationPlan": [
    { "step": "01-03 min", "title": "string", "action": "string" },
    { "step": "03-07 min", "title": "string", "action": "string" },
    { "step": "07-10 min", "title": "string", "action": "string" }
  ],
  "suggestedAnalogies": ["string", "string"],
  "keyPrerequisiteToReview": "string"
}`;
            const userPrompt = `Teacher requested coaching on topic "${targetTopic}".
Class stats: Total students = ${analytics.totalStudents}. Struggle rate = ${struggleData.struggleRate}.
Generate an actionable 10-minute classroom remediation guide that pinpoints student prerequisite gaps and gives the teacher concrete instructional steps.`;

            try {
                const res = await this.callLlm(userPrompt, systemPrompt, { maxTokens: 800, jsonMode: true });
                if (res && res.text) {
                    const parsed = this.cleanAndParseJson(res.text);
                    if (parsed && parsed.tenMinuteRemediationPlan) {
                        pedagogicalGuide = parsed;
                    }
                }
            } catch (_) {}
        }

        return {
            success: true,
            analytics,
            coaching: pedagogicalGuide
        };
    }

}

module.exports = EcoSyncEngine;
