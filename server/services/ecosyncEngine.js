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

        // TIER 1: Groq 'llama-3.3-70b-versatile'
        if (process.env.GROQ_API_KEY) {
            try {
                const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
                const completion = await groq.chat.completions.create({
                    model: 'llama-3.3-70b-versatile',
                    messages: [
                        ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
                        { role: 'user', content: prompt }
                    ],
                    max_tokens: Math.min(3800, maxTokens),
                    temperature,
                    response_format: jsonMode ? { type: 'json_object' } : undefined
                });
                const res = completion.choices?.[0]?.message?.content;
                if (res) return { text: res, tier: 'Tier 1: Groq llama-3.3-70b-versatile' };
            } catch (err1) {
                console.warn('[ecosyncEngine] Tier 1 (Groq llama-3.3-70b) failed:', err1.message);
                const rescued = this.extractFailedGeneration(err1);
                if (rescued) {
                    const parsed = this.cleanAndParseJson(rescued);
                    if (parsed) return { text: JSON.stringify(parsed), tier: 'Tier 1 Rescued: Groq llama-3.3-70b' };
                }
            }

            // TIER 2: Groq 'llama-3.1-8b-instant' (Ultra-fast, high capacity)
            try {
                const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
                const completion = await groq.chat.completions.create({
                    model: 'llama-3.1-8b-instant',
                    messages: [
                        ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
                        { role: 'user', content: prompt }
                    ],
                    max_tokens: Math.min(3500, maxTokens),
                    temperature,
                    response_format: jsonMode ? { type: 'json_object' } : undefined
                });
                const res = completion.choices?.[0]?.message?.content;
                if (res) return { text: res, tier: 'Tier 2: Groq llama-3.1-8b-instant' };
            } catch (err2) {
                console.warn('[ecosyncEngine] Tier 2 (Groq llama-3.1-8b) failed:', err2.message);
            }

            // TIER 3: Groq 'mixtral-8x7b-32768'
            try {
                const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
                const completion = await groq.chat.completions.create({
                    model: 'mixtral-8x7b-32768',
                    messages: [
                        ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
                        { role: 'user', content: prompt }
                    ],
                    max_tokens: Math.min(2500, maxTokens),
                    temperature,
                    response_format: jsonMode ? { type: 'json_object' } : undefined
                });
                const res = completion.choices?.[0]?.message?.content;
                if (res) return { text: res, tier: 'Tier 3: Groq mixtral-8x7b-32768' };
            } catch (err3) {
                console.warn('[ecosyncEngine] Tier 3 (Groq mixtral-8x7b) failed:', err3.message);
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

        // Ensure all stages are strictly normalized, enriched, and never empty
        if (activeCurriculum && Array.isArray(activeCurriculum.stages)) {
            const topicLower = canonicalTopic.toLowerCase();
            activeCurriculum.stages = activeCurriculum.stages.map((st, idx) => {
                const stageId = st.id || ['fundamentals', 'intuition', 'analogy', 'visual', 'examples', 'complexity', 'code', 'mistakes', 'practice', 'summary'][idx] || `stage_${idx}`;
                let content = st.content || {};

                // If content was returned as a raw string or flat markdown by LLM, normalize into rich object
                if (typeof content === 'string') {
                    content = {
                        overview: content,
                        text: content,
                        explanation: content,
                        blueprint: `// ${canonicalTopic}: Core Formulation & Logic\n// ${st.title || canonicalTopic}\n${content.slice(0, 180)}...`
                    };
                }

                // Guarantee visual stage has a high-quality Mermaid diagram
                if (stageId === 'visual' && !content.mermaidCode && !content.mermaid) {
                    if (topicLower.includes('tree') || topicLower.includes('bst')) {
                        content.mermaidCode = `graph TD
    Root["Root: 10"] --> Left["Left Child: 5"]
    Root --> Right["Right Child: 15"]
    Left --> L1["Leaf: 2"]
    Left --> L2["Leaf: 8"]
    Right --> R1["Leaf: 12"]
    Right --> R2["Leaf: 20"]
    style Root fill:#ea580c,stroke:#c2410c,stroke-width:2px,color:#ffffff
    style Left fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#ffffff
    style Right fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#ffffff`;
                    } else if (topicLower.includes('deep') || topicLower.includes('neural') || topicLower.includes('cnn') || topicLower.includes('network')) {
                        content.mermaidCode = `graph LR
    Input["Input Tensor\n(H x W x C)"] --> Conv["Conv Layer\n(Feature Extraction)"]
    Conv --> Act["ReLU Activation\nmax(0, x)"]
    Act --> Pool["Max Pooling\n(Downsampling)"]
    Pool --> Dense["Dense Layer\n(Feature Combinations)"]
    Dense --> Softmax["Softmax Layer\n(Class Probabilities)"]
    style Input fill:#1e293b,stroke:#3b82f6,stroke-width:2px,color:#ffffff
    style Conv fill:#ea580c,stroke:#c2410c,stroke-width:2px,color:#ffffff
    style Act fill:#f59e0b,stroke:#d97706,stroke-width:2px,color:#ffffff
    style Pool fill:#8b5cf6,stroke:#7c3aed,stroke-width:2px,color:#ffffff
    style Softmax fill:#10b981,stroke:#059669,stroke-width:2px,color:#ffffff`;
                    } else if (topicLower.includes('graph') || topicLower.includes('bfs') || topicLower.includes('dfs')) {
                        content.mermaidCode = `graph TD
    A["Source Node (s)"] --> B["Adjacent Node (u)"]
    A --> C["Adjacent Node (v)"]
    B --> D["Target Node (t)"]
    C --> D
    style A fill:#ea580c,stroke:#c2410c,stroke-width:2px,color:#ffffff
    style D fill:#10b981,stroke:#059669,stroke-width:2px,color:#ffffff`;
                    } else {
                        content.mermaidCode = `graph TD
    In["Input: ${canonicalTopic}"] --> Val{"Validate Preconditions"}
    Val -- "Valid" --> Exec["Transform & Process State"]
    Exec --> Inv{"Verify Invariants"}
    Inv -- "Holds" --> Out["Committed Output"]
    Val -- "Invalid" --> Err["Reject & Handle Gracefully"]
    style In fill:#ea580c,stroke:#c2410c,stroke-width:2px,color:#ffffff
    style Out fill:#10b981,stroke:#059669,stroke-width:2px,color:#ffffff
    style Err fill:#ef4444,stroke:#dc2626,stroke-width:2px,color:#ffffff`;
                    }
                }

                // Sanitize any mermaid diagram present
                if (content.mermaidCode) {
                    content.mermaidCode = this.sanitizeMermaid(content.mermaidCode);
                } else if (content.mermaid) {
                    content.mermaidCode = this.sanitizeMermaid(content.mermaid);
                }

                return {
                    ...st,
                    id: stageId,
                    stageNumber: st.stageNumber || (idx + 1),
                    title: st.title || `Stage ${idx + 1}: ${canonicalTopic}`,
                    pedagogy: st.pedagogy || 'University Standard',
                    voiceNarration: st.voiceNarration || st.voice_narration || (typeof st.content === 'string' ? st.content.slice(0, 160) : `Welcome to ${st.title || canonicalTopic}. Let us master the mechanics step by step.`),
                    content
                };
            });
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
    static async resolveLiveDoubt(session, doubtText, currentStageIndex = 0, studentProfile = null, options = {}) {
        const topic = session.topic || 'Computer Science';
        const currentStage = session.curriculum?.stages?.[currentStageIndex] || {};
        const stageTitle = currentStage.title || 'Current Concept';
        const mode = options.mode || session.mode || 'live_teacher';

        const profile = studentProfile || EcoSyncStorage.getProfile(session.userId || 'guest');
        const masteryScore = profile?.overallMastery ?? 70;
        const gaps = profile?.prerequisiteGaps || profile?.weaknesses || [];
        const mastered = profile?.topicsMastered || [];
        const misconceptions = (profile?.misconceptions || []).map(m => typeof m === 'string' ? m : (m.trap || m.text || '')).filter(Boolean);

        const dLower = (doubtText || '').toLowerCase();

        // ── Comprehensive Knowledge Base Fallbacks (High-yield, Structured GPT Format) ──
        let answer = '';
        if (dLower.includes('cnn') && (dLower.includes('type') || dLower.includes('types') || dLower.includes('architecture') || dLower.includes('different'))) {
            answer = `### Comprehensive Overview of CNN Architectures & Types

Convolutional Neural Networks (CNNs) specialize in processing grid-structured data like images, audio spectrograms, and sequential time-series. Here is the standard taxonomy and architectural progression:

#### 1. Dimensional Types of CNNs
- **1D-CNN (One-Dimensional):** Processes temporal or sequential data (ECG signals, text embeddings, sensor streams). Kernel slides along a single dimension: \`W_{out} = \\lfloor (W - K + 2P)/S \\rfloor + 1\`.
- **2D-CNN (Two-Dimensional):** The standard image model. Kernels slide across height and width simultaneously across color channels ($H \\times W \\times C$).
- **3D-CNN (Three-Dimensional):** Processes volumetric data (MRI/CT scans, video frames with time dimension: $T \\times H \\times W \\times C$).

#### 2. Foundational Classical Architectures
- **LeNet-5 (1998 - Yann LeCun):** The pioneer for handwritten digit recognition ($32 \\times 32$ images). Utilized: \`Input -> Conv -> AvgPool -> Conv -> AvgPool -> FC -> Output\`.
- **AlexNet (2012 - Krizhevsky et al.):** Sparked the Deep Learning revolution on ImageNet. Introduced **ReLU activation** (preventing vanishing gradients), **Dropout (0.5)** to combat overfitting, and GPU training.
- **VGGNet (VGG-16, VGG-19 - 2014):** Proved that depth matters. Replaced large filters ($11 \\times 11$, $5 \\times 5$) with homogenous cascades of small **$3 \\times 3$ filters**, effectively matching receptive fields with significantly fewer parameters.

#### 3. Modern Residual & Multi-Branch Architectures
- **ResNet (Residual Networks - He et al., 2015):** Solved the degradation/vanishing gradient problem using **Skip Connections (Residual Blocks)**:
  $$\\mathcal{H}(x) = \\mathcal{F}(x) + x$$
  Allows gradients to flow unimpeded through 50, 101, or 152+ layers.
- **Inception / GoogLeNet (Szegedy et al.):** Introduced multi-scale **Inception Modules** computing $1 \\times 1$, $3 \\times 3$, and $5 \\times 5$ convolutions in parallel to capture patterns at various spatial scales with $1 \\times 1$ bottleneck dimensional reduction.
- **MobileNet / EfficientNet:** Lightweight architectures designed for edge/mobile deployment using **Depthwise Separable Convolutions** and compound coefficient scaling.

#### 4. Practical Implementation (PyTorch 2D Block)
\`\`\`python
import torch
import torch.nn as nn

class ConvBlock(nn.Module):
    def __init__(self, in_channels, out_channels):
        super().__init__()
        self.block = nn.Sequential(
            nn.Conv2d(in_channels, out_channels, kernel_size=3, padding=1),
            nn.BatchNorm2d(out_channels),
            nn.ReLU(inplace=True),
            nn.MaxPool2d(kernel_size=2, stride=2)
        )
    def forward(self, x):
        return self.block(x)
\`\`\``;
        } else if (dLower.includes('cnn') || dLower.includes('convolutional')) {
            answer = `### Understanding Convolutional Neural Networks (CNN)

A **Convolutional Neural Network (CNN)** is a deep learning architecture inspired by the biological visual cortex. Instead of fully connecting every pixel to every neuron (which causes an exponential explosion in parameters), CNNs leverage **Local Receptive Fields**, **Shared Weights**, and **Spatial Translation Invariance**.

#### Core Architectural Pipeline
1. **Convolutional Layer:** Applies a learnable matrix of weights (a **kernel / filter**) sliding across the input tensor using cross-correlation:
   $$S(i, j) = (I * K)(i, j) = \\sum_m \\sum_n I(i - m, j - n) K(m, n)$$
2. **Activation Layer (ReLU):** Introduces non-linearity ($f(x) = \\max(0, x)$) so the network can learn complex feature geometries.
3. **Pooling Layer (Max/Average):** Downsamples spatial dimensions ($H \\times W$) to reduce computational complexity and provide spatial translation invariance.
4. **Fully Connected (Dense) Head:** Flattens high-level feature maps into class logits via a final Softmax layer.

#### Why CNNs Outperform Standard MLPs for Images
- **Parameter Sharing:** A $3 \\times 3$ kernel has only 9 weights plus bias, regardless of whether the image is $28 \\times 28$ or $1024 \\times 1024$.
- **Translation Invariance:** An edge, corner, or texture learned in the top-left corner is recognized anywhere in the image.`;
        } else if (dLower.includes('binary tree') || (dLower.includes('tree') && !dLower.includes('street'))) {
            answer = `### What is a Binary Tree? Formal Definition, Mechanics & Types

A **Binary Tree** is a hierarchical, non-linear data structure where each node contains a data payload and at most **two children**, formally designated as the **left child** and **right child**.

\`\`\`mermaid
graph TD
    Root["Root: 10"] --> Left["Left Child: 5"]
    Root --> Right["Right Child: 15"]
    Left --> L_Left["Leaf: 2"]
    Left --> L_Right["Leaf: 8"]
    Right --> R_Left["Leaf: 12"]
    Right --> R_Right["Leaf: 20"]
    style Root fill:#ea580c,stroke:#c2410c,stroke-width:2px,color:#ffffff
    style Left fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#ffffff
    style Right fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#ffffff
\`\`\`

#### Key Structural Properties
- **Maximum nodes at level $L$:** $2^L$ (where root is level 0).
- **Maximum total nodes in tree of height $H$:** $2^{H+1} - 1$.
- **Minimum possible height for $N$ nodes:** $\\lfloor \\log_2(N) \\rfloor$.

#### Common Classifications
1. **Full Binary Tree:** Every node has either 0 or 2 children (no nodes with 1 child).
2. **Complete Binary Tree:** All levels are completely filled except possibly the last level, which is filled from left to right.
3. **Perfect Binary Tree:** All internal nodes have 2 children and all leaves are at the exact same depth.
4. **Binary Search Tree (BST):** Invariant: For any node $X$, all values in $X$'s left subtree are strictly $< X$, and all values in right subtree are $> X$. Allows average $O(\\log N)$ lookup.

#### Standard Traversals
- **Inorder (Left, Root, Right):** Produces strictly sorted ascending order in a BST.
- **Preorder (Root, Left, Right):** Ideal for serializing/copying the tree.
- **Postorder (Left, Right, Root):** Ideal for deleting trees and evaluating mathematical expression trees.
- **Level-Order (BFS):** Explores node-by-node using an auxiliary Queue.`;
        } else if (dLower.includes('deep learning') || dLower.includes('neural net') || dLower.includes('neuron')) {
            answer = `### Deep Learning & Neural Network Foundations

**Deep Learning** is a subset of Machine Learning based on Artificial Neural Networks with multiple representation layers. Each successive layer learns increasingly abstract representations of the raw input.

#### 1. The Artificial Neuron (Perceptron Model)
A neuron computes a weighted sum of inputs, adds an intrinsic bias term, and applies a non-linear activation function:
$$z = \\sum_{i=1}^{n} w_i x_i + b = \\mathbf{w}^T \\mathbf{x} + b$$
$$a = \\sigma(z)$$

#### 2. Essential Activation Functions
- **ReLU (Rectified Linear Unit):** $\\sigma(z) = \\max(0, z)$ — Standard default; computationally efficient, avoids saturation for positive activations.
- **Sigmoid:** $\\sigma(z) = \\frac{1}{1 + e^{-z}}$ — Squeezes values between $(0, 1)$, ideal for binary classification probabilities.
- **Softmax:** Multi-class generalization converting output logits into a valid probability distribution where $\\sum p_i = 1$.

#### 3. How Neural Networks Learn
1. **Forward Propagation:** Inputs propagate through hidden layers to generate predictions $\\hat{y}$.
2. **Loss Computation:** Measures discrepancy between $\\hat{y}$ and true ground-truth $y$ (e.g. Cross-Entropy Loss: $\\mathcal{L} = -\\sum y_i \\log \\hat{y}_i$).
3. **Backpropagation:** Computes partial derivatives $\\frac{\\partial \\mathcal{L}}{\\partial w}$ via the Chain Rule of Calculus.
4. **Gradient Descent:** Updates weights in the opposite direction of the gradient:
   $$w \\leftarrow w - \\eta \\frac{\\partial \\mathcal{L}}{\\partial w}$$`;
        } else {
            answer = `### Analysis: "${doubtText}" for ${topic}

Regarding **${topic}** (${stageTitle}):

1. **First Principles Insight:** The primary operational guarantee of this concept is maintaining invariant correctness as scale or input complexity increases.
2. **State & Execution Trace:** Always trace state mutations starting from the base case or boundary condition. Ensure that preconditions are satisfied prior to mutating memory.
3. **Practical Application:** When building production solutions, balance time complexity (runtime throughput) against space complexity (auxiliary stack/heap allocation).`;
        }

        // ── LLM Cascade with Mode-Tailored Prompts ──
        if (process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY) {
            const contextLine = `Student Background Knowledge & Telemetry:
- Target Concept: ${topic}
- Current Stage: ${stageTitle}
- Overall Concept Mastery: ${masteryScore}%
- Mastered Concepts: [${mastered.slice(0, 4).join(', ') || 'Foundations'}]
- Known Prerequisite Gaps & Struggles: [${gaps.slice(0, 4).join(', ') || 'None recorded'}]
- Preferred Style: ${profile?.preferredMethod || 'visual'}`;

            let systemInstruction = 'You are an empathetic, world-class computer science professor and software architect.';
            let prompt = '';
            let maxTokens = 1500;

            if (mode === 'chatgpt' || mode === 'content') {
                systemInstruction = 'You are EduSync ChatGPT Mode: an elite senior AI researcher, software architect, and educator. Provide comprehensive, deeply structured responses formatted in rich Markdown with headings, bullet points, code snippets, mathematical expressions, and real-world taxonomy.';
                prompt = `The user asked the following question about "${topic}" (Context: ${stageTitle}):
Question: "${doubtText}"
${contextLine}

Requirements for your response:
1. Provide a comprehensive, structured response formatted in clean Markdown.
2. Structure your response logically:
   - ## Overview & Intuition
   - ## Architectural Details / Types / Taxonomy (break down all distinct types or components with bullet points and bold names)
   - ## Mathematical Formulations & Working Principles (use clean formulas where applicable)
   - ## Code or Practical Implementation (concise, working snippet in Python or C++)
   - ## Real-World Applications & Edge Cases
3. Do NOT compress into 2 sentences. Give a full, high-yield explanation like GPT-4 / Claude would.
Return JSON: { "answer": "string (formatted with markdown, newlines, headings, and code blocks)", "quickTip": "string" }`;
            } else if (mode === 'practice') {
                systemInstruction = 'You are an interactive Socratic tutor guiding a student through active recall and problem-solving.';
                prompt = `A student working through practice questions on "${topic}" asked: "${doubtText}".
${contextLine}
Guide them with Socratic pedagogy:
1. Explain the underlying invariant or mental model clearly.
2. If they are asking about why an option is right or wrong, break down the boundary condition.
3. Offer a guiding follow-up question to test their understanding.
Return JSON: { "answer": "string", "quickTip": "string" }`;
                maxTokens = 800;
            } else {
                // live_teacher mode
                systemInstruction = 'You are EduSync Live Classroom Faculty.';
                prompt = `A student in a live virtual classroom asked a doubt about "${topic}" during stage "${stageTitle}":
"${doubtText}"
${contextLine}

Pedagogical Directives:
1. If the concept is visual or structural (e.g. Binary Trees, Graphs, Neural Networks, Memory pointers), provide a clear explanation AND include a Mermaid diagram or ASCII diagram if helpful.
2. If the concept is mathematical (e.g. time complexity, loss functions, probabilities), provide clear step-by-step mathematical reasoning.
3. Be clear, inspiring, and direct.
Return JSON: { "answer": "string", "quickTip": "string" }`;
                maxTokens = 1200;
            }

            try {
                const res = await this.callLlm(prompt, systemInstruction, { maxTokens, jsonMode: true });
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
            answer,
            mode
        });

        return {
            doubt: doubtText,
            answer,
            stageTitle,
            mode,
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
