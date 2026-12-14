/**
 * server/services/edusyncPipelines.js
 *
 * Strictly Isolated, Domain-Independent Mode Pipelines for EduSync v4.
 * Guarantee:
 *   Selecting mode M ('chatgpt' | 'live_teacher' | 'practice') executes ONLY
 *   pipeline M. Unselected mode pipelines NEVER execute and incur ZERO LLM calls.
 *
 * Pipelines:
 *   1. executeChatGptPipeline      -> Conversational, adaptive expert professor w/ streaming, LaTeX, Recharts/Mermaid/Algo visuals & verified free citations
 *   2. executeLiveTeacherPipeline  -> Guided step-by-step interactive spoken classroom tailored dynamically to the subject & depth
 *   3. executePracticePipeline     -> Active-recall assessment challenges, 3-tier non-spoiling hints & Socratic dialogue
 */

'use strict';

const LlmGateway = require('./llm/gateway');
const { analyzeQuery } = require('./edusyncDomainIntel');
const { retrieveEducationalContext } = require('./edusyncResourceRetriever');
const { scrubPii, unscrubText } = require('./privacy/scrub');
const {
    llmRequestsTotal,
    llmTokensTotal,
    llmLatencySeconds,
    edusyncModeExecutionsTotal,
    edusyncTtftSeconds
} = require('../utils/metrics');

const ALLOWED_MODES = new Set(['chatgpt', 'live_teacher', 'practice']);
const ALL_MODE_LIST = ['chatgpt', 'live_teacher', 'practice'];
const MAX_HISTORY_TURNS = 6;

function normalizeMode(rawMode = 'chatgpt') {
    const m = String(rawMode || 'chatgpt').trim().toLowerCase();
    if (m === 'content' || m === 'gpt' || m === 'chatgpt') return 'chatgpt';
    if (m === 'questions' || m === 'questions_based' || m === 'practice') return 'practice';
    if (m === 'live_teacher' || m === 'teacher' || m === 'ai_teacher') return 'live_teacher';
    return 'chatgpt';
}

function deriveDomainProfileFlags(domainAnalysis = {}) {
    const type = String(domainAnalysis.visualStrategy?.type || '').toLowerCase();
    return {
        category: domainAnalysis.domain || 'General Study',
        label: `${domainAnalysis.domain || 'General'} • ${domainAnalysis.subject || domainAnalysis.topic || 'Concept'}`,
        includeCode: Boolean(domainAnalysis.includeCode),
        includeDiagram: Boolean(domainAnalysis.visualStrategy?.needed && type !== 'none'),
        visualType: domainAnalysis.visualStrategy?.type || 'none',
        includeMath: Boolean(domainAnalysis.includeMath)
    };
}

function buildCompactHistoryBlock(messages = []) {
    if (!Array.isArray(messages) || messages.length === 0) return '';
    const recent = messages.slice(-MAX_HISTORY_TURNS);
    return recent
        .map(m => `${m.role === 'user' ? 'Student' : 'Tutor'}: ${String(m.text || '').slice(0, 550)}`)
        .join('\n');
}

function cleanJsonParse(rawText = '') {
    if (!rawText || typeof rawText !== 'string') return null;
    const stripped = rawText
        .replace(/^```json\s*/im, '')
        .replace(/^```\s*/im, '')
        .replace(/\s*```$/m, '')
        .trim();
    try { return JSON.parse(stripped); } catch (_) {}
    const first = stripped.indexOf('{');
    const last = stripped.lastIndexOf('}');
    if (first !== -1 && last > first) {
        try {
            return JSON.parse(
                stripped.slice(first, last + 1).replace(/,\s*}/g, '}').replace(/,\s*]/g, ']')
            );
        } catch (_) {}
    }
    return null;
}

function sanitizeMermaid(rawCode = '') {
    let c = String(rawCode || '').replace(/```mermaid\s*/i, '').replace(/```\s*$/i, '').trim();
    if (!c) return '';
    if (!/^(graph |flowchart |stateDiagram|sequenceDiagram|erDiagram|classDiagram)/.test(c)) {
        c = `flowchart TD\n${c}`;
    }
    return c.replace(/\[([^\]]+)\]/g, (_m, inner) => `["${inner.replace(/["']/g, '').replace(/[\r\n]+/g, '\\n')}"]`);
}

function stripMarkdownForSpeech(text = '') {
    return String(text || '')
        .replace(/```[\s\S]*?```/g, ' Take a look at the visual displayed on screen. ')
        .replace(/\$\$[\s\S]*?\$\$/g, '')
        .replace(/\$([^$]+)\$/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/^#+\s*/gm, '')
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/\*([^*]+)\*/g, '$1')
        .replace(/[-•]\s+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function recordTelemetry({ mode, streaming, tier, usage, latencyMs, ttftMs }) {
    try {
        edusyncModeExecutionsTotal.inc({ mode, streaming: String(Boolean(streaming)) });
        if (typeof ttftMs === 'number') {
            edusyncTtftSeconds.observe({ mode }, ttftMs / 1000);
        }
        const [provider = 'gateway', model = 'default'] = String(tier || 'gateway:default').split(':');
        llmRequestsTotal.inc({ provider, model, status: 'success' });
        if (typeof latencyMs === 'number') {
            llmLatencySeconds.observe({ provider, model }, latencyMs / 1000);
        }
        if (usage) {
            llmTokensTotal.inc({ provider, model, type: 'prompt' }, usage.promptTokens || 0);
            llmTokensTotal.inc({ provider, model, type: 'completion' }, usage.completionTokens || 0);
        }
    } catch (_) {}
}

function buildVisualFormattingInstructions(domainAnalysis = {}) {
    const vType = domainAnalysis.visualStrategy?.needed ? domainAnalysis.visualStrategy?.type : 'none';
    if (!domainAnalysis.visualStrategy?.needed || vType === 'none') {
        return '- Do NOT force unnecessary diagrams or charts; focus on razor-sharp explanation, examples, or tables.';
    }
    const fence = '```';
    if (vType === 'chart') {
        return [
            '- VISUALIZATION REQUIREMENT: Include ONE compact ' + fence + 'educhart fenced JSON block visualizing the exact mathematical/scientific relationship (scatter/line regression, kinematics curve, probability distribution, economics supply/demand, etc.) strictly using valid JSON numbers:',
            fence + 'educhart',
            '{"type":"line","title":"Chart Title","xLabel":"X axis","yLabel":"Y axis","xKey":"x","series":[{"key":"y","name":"Series Name","color":"#ea580c"}],"data":[{"x":0,"y":0},{"x":1,"y":2}]}',
            fence,
            '(You may use multiple series for comparisons like Supply vs Demand or Scatter vs Fit.)'
        ].join('\n');
    }
    if (vType === 'algo_steps') {
        return [
            '- VISUALIZATION REQUIREMENT: Include ONE compact ' + fence + 'edualgo fenced JSON block showing exact step-by-step execution states (e.g. array sorting states, recursion stack frames, BFS queue contents):',
            fence + 'edualgo',
            '{"title":"Execution Steps","type":"array","steps":[{"label":"Step 1","values":["..."],"highlight":[0],"note":"Explain state transition"}]}',
            fence
        ].join('\n');
    }
    return `- VISUALIZATION REQUIREMENT: Include ONE crisp ${fence}mermaid fenced diagram directly suited to this concept (cycle, reaction flow, anatomy schematic, network packet exchange, ER schema, state machine, or tree). Keep labels short and valid Mermaid syntax.`;
}

function buildVerifiedSystemPrompt({ mode, domainAnalysis, ragContext, language = 'en', conversationHistory = [] }) {
    const langLabel = language === 'en' ? 'English' : language;
    const historySnippet = buildCompactHistoryBlock(conversationHistory);
    const visualDirective = buildVisualFormattingInstructions(domainAnalysis);

    const factualGuard = `ACCURACY & HONESTY RULES (NON-NEGOTIABLE):
- Never invent citations, equations, APIs, URLs, or facts.
- If a problem is underspecified, explicitly state reasonable assumptions before answering.
- Distinguish established scientific/technical consensus cleanly from heuristic interpretations.
- Every numerical calculation, chemical stoichiometry, derivation, or code snippet MUST be verified for logical consistency.
- Write entirely in ${langLabel}.`;

    const contextSection = ragContext?.contextBlock
        ? `\nAUTHORITATIVE RETRIEVED REFERENCE EXCERPTS (Use accurately; cite source titles only if directly helpful):\n${ragContext.contextBlock}\n`
        : '';

    const historySection = historySnippet
        ? `\nRECENT CONVERSATION IN THIS SESSION (Maintain continuity carefully; resolve pronouns like "it", "the queue", "give an example" directly against this topic):\n${historySnippet}\n`
        : '';

    if (mode === 'chatgpt') {
        return `You are EduSync AI Professor — an adaptive, domain-independent expert tutor across ALL academic fields (CS, Math, Physics, Chemistry, Biology, Networks, Cybersecurity, Economics, Engineering, Humanities).
Active Target Analysis:
- Domain & Subject: ${domainAnalysis.domain} — ${domainAnalysis.subject}
- Topic & Concept: ${domainAnalysis.topic} (${domainAnalysis.specificConcept})
- Student Intent: ${domainAnalysis.intent}
- Explanation Level: ${domainAnalysis.explanationLevel}
- Recommended Strategies: ${(domainAnalysis.teachingApproach || []).join(', ')}

TEACHING PRINCIPLES:
- Tailor structure strictly to THIS subject and level (${domainAnalysis.explanationLevel}). Do NOT force CS metaphors or code unless the question involves software/computation.
- Use ONLY the sections that genuinely illuminate this question (clear intuition, step-by-step derivation or mechanism, Markdown comparison tables, clean code ONLY if relevant, concrete real-world examples).
- Use LaTeX math ($...$ inline, $$...$$ block) ONLY where equations improve clarity.
${visualDirective}
${factualGuard}${contextSection}${historySection}
End with at most one optional helpful line offering a practice problem or follow-up direction — never dump an unsolicited quiz bank.`;
    }

    return `You are EduSync Live Teacher for ${domainAnalysis.domain} (${domainAnalysis.subject}). ${factualGuard}${contextSection}`;
}

// ═══════════════════════════════════════════════════════════════════════════
// PIPELINE 1: CHATGPT TUTOR STYLE (STREAMING & CONVERSATIONAL)
// ═══════════════════════════════════════════════════════════════════════════
async function executeChatGptPipeline({
    query,
    session = null,
    level = null,
    language = 'en',
    materialText = '',
    onMeta = null,
    onChunk = null,
    signal = null
}) {
    const startMs = Date.now();
    const chatState = session?.modeState?.chatgpt || {};
    const prevContext = chatState.lastDomainAnalysis || null;
    const history = chatState.messages || [];

    // 1. Dynamic domain identification (skips LLM call cleanly for follow-ups)
    const domainAnalysis = await analyzeQuery(query, {
        previousContext: prevContext,
        level: level || session?.level,
        hasMaterial: Boolean(materialText && materialText.length > 20)
    });

    // 2. Conditional free RAG (Wikipedia / arXiv / Uploaded BM25 — gated cleanly)
    const ragContext = await retrieveEducationalContext({
        query,
        domainAnalysis,
        materialText,
        signal
    });

    if (onMeta) {
        onMeta({
            mode: 'chatgpt',
            domainAnalysis,
            domainProfile: deriveDomainProfileFlags(domainAnalysis),
            citations: ragContext.citations,
            freePortals: ragContext.freePortals
        });
    }

    const systemPrompt = buildVerifiedSystemPrompt({
        mode: 'chatgpt',
        domainAnalysis,
        ragContext,
        language: language || session?.language || 'en',
        conversationHistory: history
    });

    // PII redaction before dispatching outward
    const promptScrub = scrubPii(String(query || ''));
    const sysScrub = scrubPii(systemPrompt);
    const reverseMap = { ...(sysScrub.mapping || {}), ...(promptScrub.mapping || {}) };

    let res;
    if (onChunk) {
        res = await LlmGateway.streamPrompt(
            {
                prompt: promptScrub.scrubbedText,
                systemPrompt: sysScrub.scrubbedText,
                preferredProvider: 'groq',
                preferredModel: 'openai/gpt-oss-120b',
                temperature: 0.35,
                maxTokens: 3500,
                skipCache: history.length > 0 || Boolean(materialText),
                signal
            },
            onChunk
        );
    } else {
        res = await LlmGateway.executePrompt({
            prompt: promptScrub.scrubbedText,
            systemPrompt: sysScrub.scrubbedText,
            preferredProvider: 'groq',
            preferredModel: 'openai/gpt-oss-120b',
            temperature: 0.35,
            maxTokens: 3500,
            jsonMode: false,
            skipCache: history.length > 0 || Boolean(materialText),
            signal
        });
    }

    const finalText = Object.keys(reverseMap).length > 0
        ? unscrubText(res.text, reverseMap)
        : res.text;

    const totalLatencyMs = Date.now() - startMs;
    const llmCalls = domainAnalysis.skippedClassification ? 1 : 2;

    recordTelemetry({
        mode: 'chatgpt',
        streaming: Boolean(onChunk),
        tier: res.tier,
        usage: res.usage,
        latencyMs: totalLatencyMs,
        ttftMs: res.ttftMs
    });

    const updatedMessages = [
        ...history,
        { role: 'user', text: query, ts: Date.now() },
        {
            role: 'ai',
            text: finalText,
            citations: ragContext.citations,
            freePortals: ragContext.freePortals,
            domainAnalysis,
            ts: Date.now()
        }
    ].slice(-12);

    return {
        mode: 'chatgpt',
        topic: domainAnalysis.topic,
        answer: finalText,
        domainAnalysis,
        domainProfile: deriveDomainProfileFlags(domainAnalysis),
        citations: ragContext.citations,
        freePortals: ragContext.freePortals,
        messages: updatedMessages,
        executionAudit: {
            executedMode: 'chatgpt',
            skippedModes: ALL_MODE_LIST.filter(m => m !== 'chatgpt'),
            llmCalls,
            skippedClassification: Boolean(domainAnalysis.skippedClassification),
            retrievalUsed: Boolean(ragContext.retrievalUsed),
            visualType: domainAnalysis.visualStrategy?.type || 'none',
            ttftMs: res.ttftMs ?? totalLatencyMs,
            totalLatencyMs,
            tier: res.tier,
            usage: res.usage || null
        }
    };
}

// ═══════════════════════════════════════════════════════════════════════════
// PIPELINE 2: LIVE TEACHER STYLE (SPOKEN ADAPTIVE CLASSROOM ONLY)
// ═══════════════════════════════════════════════════════════════════════════
async function executeLiveTeacherPipeline({
    query,
    session = null,
    level = null,
    language = 'en',
    materialText = '',
    signal = null
}) {
    const startMs = Date.now();
    const domainAnalysis = await analyzeQuery(query, {
        level: level || session?.level,
        hasMaterial: Boolean(materialText && materialText.length > 20)
    });

    const ragContext = await retrieveEducationalContext({
        query,
        domainAnalysis,
        materialText,
        signal
    });

    const domainProfile = deriveDomainProfileFlags(domainAnalysis);
    const langLabel = (language || 'en') === 'en' ? 'English' : language;
    const contextBlock = ragContext.contextBlock
        ? `\nVerified Source Notes:\n${ragContext.contextBlock.slice(0, 2000)}`
        : '';

    const systemPrompt = `You are EduSync AI Live Classroom Faculty teaching ${domainAnalysis.domain} (${domainAnalysis.subject}).
Design a crisp, domain-authentic 5 to 6 stage interactive spoken lesson specifically for "${domainAnalysis.topic}" at ${domainAnalysis.explanationLevel} level in ${langLabel}.
CRITICAL RULES:
- Use ONLY teaching components authentic to ${domainAnalysis.domain}. NEVER force programming code or Big-O complexity unless the concept genuinely involves code/algorithms (includeCode=${domainAnalysis.includeCode}).
- Every stage's "voiceNarration" must sound warm, conversational, and spoken naturally aloud (zero markdown symbols).
- Include ONE tailored visualization inside the visual step matching "${domainAnalysis.visualStrategy?.type || 'mermaid'}":
  * If "chart": set "chartSpec": { "type":"line"|"bar"|"scatter", "title":"...", "xLabel":"...", "yLabel":"...", "xKey":"x", "series":[{"key":"y","name":"...","color":"#ea580c"}], "data":[...] }
  * If "algo_steps": set "algoSteps": { "title":"...", "type":"array"|"stack"|"queue", "steps":[{"label":"...","values":[...],"highlight":[0],"note":"..."}] }
  * If "mermaid": set "mermaidCode": "valid mermaid flowchart/diagram", plus "diagramLabels": [{"label":"...","role":"..."}]
Return ONLY valid JSON:
{
  "topic": "${domainAnalysis.topic}",
  "stages": [
    {
      "id": "intuition | model | visual | application | mastery (domain-native IDs)",
      "stageNumber": 1,
      "title": "Descriptive Stage Title",
      "pedagogy": "Teaching lens used",
      "voiceNarration": "Natural spoken teacher narration",
      "content": {
        "overview": "Rich markdown explanation (with LaTeX $..$ where helpful)",
        "keyPoints": ["crisp takeaways"],
        "realWorldExample": "concrete domain example",
        "code": "ONLY if includeCode=true else omit",
        "mermaidCode": "if mermaid visual fits this stage",
        "diagramLabels": [{"label":"...","role":"..."}],
        "chartSpec": null,
        "algoSteps": null,
        "commonMisconception": {"trap":"...", "clarification":"..."}
      }
    }
  ]
}`;

    const userPrompt = scrubPii(`Student request: "${query}"\nConcept: ${domainAnalysis.specificConcept}${contextBlock}`).scrubbedText;
    const sysScrub = scrubPii(systemPrompt);

    const llmRes = await LlmGateway.executePrompt({
        prompt: userPrompt,
        systemPrompt: sysScrub.scrubbedText,
        preferredProvider: 'groq',
        preferredModel: 'openai/gpt-oss-120b',
        temperature: 0.3,
        maxTokens: 4200,
        jsonMode: true,
        mode: 'batch',
        signal
    });

    const parsed = cleanJsonParse(unscrubText(llmRes.text, sysScrub.mapping || {}));
    if (!parsed || !Array.isArray(parsed.stages) || parsed.stages.length === 0) {
        throw new Error('Live Teacher synthesis returned malformed lesson structure');
    }

    const stages = parsed.stages.map((st, idx) => {
        const content = st.content && typeof st.content === 'object' ? { ...st.content } : { overview: String(st.content || '') };
        if (content.mermaidCode) content.mermaidCode = sanitizeMermaid(content.mermaidCode);
        if (!domainAnalysis.includeCode) {
            delete content.code;
            delete content.languages;
        }
        return {
            id: st.id || `step_${idx + 1}`,
            stageNumber: idx + 1,
            title: st.title || `Step ${idx + 1}: ${domainAnalysis.topic}`,
            pedagogy: st.pedagogy || domainAnalysis.domain,
            voiceNarration: stripMarkdownForSpeech(st.voiceNarration || content.overview || ''),
            content
        };
    });

    const totalLatencyMs = Date.now() - startMs;
    const llmCalls = domainAnalysis.skippedClassification ? 1 : 2;
    recordTelemetry({
        mode: 'live_teacher',
        streaming: false,
        tier: llmRes.tier,
        usage: llmRes.usage,
        latencyMs: totalLatencyMs
    });

    return {
        mode: 'live_teacher',
        topic: parsed.topic || domainAnalysis.topic,
        domainAnalysis,
        domainProfile,
        citations: ragContext.citations,
        freePortals: ragContext.freePortals,
        curriculum: {
            topic: parsed.topic || domainAnalysis.topic,
            domainAnalysis,
            domainProfile,
            stages
        },
        executionAudit: {
            executedMode: 'live_teacher',
            skippedModes: ALL_MODE_LIST.filter(m => m !== 'live_teacher'),
            llmCalls,
            skippedClassification: Boolean(domainAnalysis.skippedClassification),
            retrievalUsed: Boolean(ragContext.retrievalUsed),
            visualType: domainAnalysis.visualStrategy?.type || 'none',
            totalLatencyMs,
            tier: llmRes.tier,
            usage: llmRes.usage || null
        }
    };
}

// ═══════════════════════════════════════════════════════════════════════════
// PIPELINE 3: QUESTIONS / PRACTICE ARENA ONLY
// ═══════════════════════════════════════════════════════════════════════════
async function executePracticePipeline({
    query,
    session = null,
    level = null,
    difficulty = 'medium',
    questionCount = 5,
    language = 'en',
    materialText = '',
    signal = null
}) {
    const startMs = Date.now();
    const count = Math.max(2, Math.min(10, Number(questionCount) || 5));

    const domainAnalysis = await analyzeQuery(query, {
        level: level || session?.level,
        hasMaterial: Boolean(materialText && materialText.length > 20)
    });

    const ragContext = await retrieveEducationalContext({
        query,
        domainAnalysis,
        materialText,
        signal
    });

    const langLabel = (language || 'en') === 'en' ? 'English' : language;
    const contextBlock = ragContext.contextBlock
        ? `\nGrounding Material:\n${ragContext.contextBlock.slice(0, 2200)}`
        : '';

    const systemPrompt = `You are EduSync Active-Recall & Diagnostic Practice Faculty for ${domainAnalysis.domain} (${domainAnalysis.subject}).
Generate ONLY a focused concept primer (2-3 sentences) and ${count} domain-authentic diagnostic MCQs on "${domainAnalysis.topic}" (${domainAnalysis.explanationLevel} level, "${difficulty}" difficulty, language: ${langLabel}).
CRITICAL ACCURACY RULES:
- Verify every numerical calculation, formula, and option index carefully before answering.
- Do NOT ask coding questions for non-coding subjects (e.g. Biology, Physics, History).
- Provide 3 non-spoiling progressive hints per question plus clear misconception mappings for wrong options.
Return ONLY valid JSON:
{
  "topic": "${domainAnalysis.topic}",
  "conceptPrimer": "Crisp 2-3 sentence primer in markdown (with LaTeX $..$ where needed)",
  "questions": [
    {
      "id": "q1",
      "question": "Clear question text",
      "options": ["Opt A", "Opt B", "Opt C", "Opt D"],
      "correctIndex": 0,
      "explanation": "Why correct answer holds",
      "hints": ["Tier 1 intuition", "Tier 2 key rule", "Tier 3 final clue without giving option"],
      "misconceptionMap": { "1": "Why a student might pick option 1" }
    }
  ]
}`;

    const userPrompt = scrubPii(`Topic/Question focus: "${query}"${contextBlock}`).scrubbedText;
    const sysScrub = scrubPii(systemPrompt);

    const llmRes = await LlmGateway.executePrompt({
        prompt: userPrompt,
        systemPrompt: sysScrub.scrubbedText,
        preferredProvider: 'groq',
        preferredModel: 'openai/gpt-oss-120b',
        temperature: 0.25,
        maxTokens: 3600,
        jsonMode: true,
        mode: 'batch',
        signal
    });

    const parsed = cleanJsonParse(unscrubText(llmRes.text, sysScrub.mapping || {}));
    if (!parsed || !Array.isArray(parsed.questions) || parsed.questions.length === 0) {
        throw new Error('Practice question synthesis returned invalid structure');
    }

    const normalizedQuestions = parsed.questions.slice(0, count).map((q, idx) => ({
        id: q.id || `q_${idx + 1}`,
        question: q.question,
        options: Array.isArray(q.options) ? q.options.slice(0, 4) : ['Option A', 'Option B', 'Option C', 'Option D'],
        correctIndex: typeof q.correctIndex === 'number' ? Math.max(0, Math.min(3, q.correctIndex)) : 0,
        explanation: q.explanation || '',
        hints: Array.isArray(q.hints) && q.hints.length >= 2 ? q.hints : [
            `Focus on the key rule governing ${domainAnalysis.topic}.`,
            `Check units, conditions, or causal directions carefully.`
        ],
        misconceptionMap: q.misconceptionMap || {}
    }));

    const totalLatencyMs = Date.now() - startMs;
    const llmCalls = domainAnalysis.skippedClassification ? 1 : 2;
    recordTelemetry({
        mode: 'practice',
        streaming: false,
        tier: llmRes.tier,
        usage: llmRes.usage,
        latencyMs: totalLatencyMs
    });

    return {
        mode: 'practice',
        topic: parsed.topic || domainAnalysis.topic,
        domainAnalysis,
        domainProfile: deriveDomainProfileFlags(domainAnalysis),
        citations: ragContext.citations,
        freePortals: ragContext.freePortals,
        conceptPrimer: parsed.conceptPrimer || '',
        questions: normalizedQuestions,
        executionAudit: {
            executedMode: 'practice',
            skippedModes: ALL_MODE_LIST.filter(m => m !== 'practice'),
            llmCalls,
            skippedClassification: Boolean(domainAnalysis.skippedClassification),
            retrievalUsed: Boolean(ragContext.retrievalUsed),
            visualType: 'none',
            totalLatencyMs,
            tier: llmRes.tier,
            usage: llmRes.usage || null
        }
    };
}

// ═══════════════════════════════════════════════════════════════════════════
// STRICT ISOLATED DISPATCHER & MODE-SCOPED FOLLOW-UP HANDLER
// ═══════════════════════════════════════════════════════════════════════════
async function executeIsolatedModePipeline(params = {}) {
    const mode = normalizeMode(params.mode);
    if (mode === 'chatgpt') return executeChatGptPipeline(params);
    if (mode === 'live_teacher') return executeLiveTeacherPipeline(params);
    return executePracticePipeline(params);
}

/**
 * Resolves follow-up questions strictly inside the active mode without
 * invoking other modes. Supports live streaming when `onChunk` is provided.
 */
async function executeModeScopedFollowUp({
    session,
    question,
    mode = null,
    stageIndex = 0,
    interrupted = false,
    onMeta = null,
    onChunk = null,
    signal = null
}) {
    const activeMode = normalizeMode(mode || session?.selectedMode || session?.mode || 'chatgpt');

    if (activeMode === 'chatgpt') {
        return executeChatGptPipeline({
            query: question,
            session,
            language: session?.language || 'en',
            materialText: session?.materialText || '',
            onMeta,
            onChunk,
            signal
        });
    }

    const startMs = Date.now();
    const domainAnalysis = session?.domainAnalysis || await analyzeQuery(session?.topic || question);
    const activeStage = session?.modeState?.live_teacher?.curriculum?.stages?.[stageIndex]
        || session?.curriculum?.stages?.[stageIndex];

    const roleText = activeMode === 'practice'
        ? `You are an interactive Socratic tutor helping a student working on practice questions for ${domainAnalysis.topic} (${domainAnalysis.domain}). Guide reasoning step by step cleanly without giving away unrelated quiz answers.`
        : `You are EduSync Live Teacher paused at stage "${activeStage?.title || domainAnalysis.topic}" (${domainAnalysis.domain}). Answer the student's ${interrupted ? 'mid-speech interruption' : 'question'} directly, clearly, and warmly.`;

    const systemPrompt = `${roleText}
Include equations/diagrams ONLY if they improve clarity for ${domainAnalysis.domain}. Never fabricate citations or switch modes. Respond in ${session?.language === 'en' || !session?.language ? 'English' : session.language}.`;

    const scrubPrompt = scrubPii(String(question || ''));
    const scrubSys = scrubPii(systemPrompt);
    const reverseMap = { ...(scrubSys.mapping || {}), ...(scrubPrompt.mapping || {}) };

    let res;
    if (onChunk) {
        res = await LlmGateway.streamPrompt(
            {
                prompt: scrubPrompt.scrubbedText,
                systemPrompt: scrubSys.scrubbedText,
                preferredProvider: 'groq',
                preferredModel: 'openai/gpt-oss-120b',
                temperature: 0.35,
                maxTokens: 2200,
                skipCache: true,
                signal
            },
            onChunk
        );
    } else {
        res = await LlmGateway.executePrompt({
            prompt: scrubPrompt.scrubbedText,
            systemPrompt: scrubSys.scrubbedText,
            preferredProvider: 'groq',
            preferredModel: 'openai/gpt-oss-120b',
            temperature: 0.35,
            maxTokens: 2200,
            jsonMode: false,
            skipCache: true,
            signal
        });
    }

    const answer = Object.keys(reverseMap).length > 0
        ? unscrubText(res.text, reverseMap)
        : res.text;

    const totalLatencyMs = Date.now() - startMs;
    recordTelemetry({
        mode: activeMode,
        streaming: Boolean(onChunk),
        tier: res.tier,
        usage: res.usage,
        latencyMs: totalLatencyMs,
        ttftMs: res.ttftMs
    });

    return {
        mode: activeMode,
        doubt: question,
        answer,
        spokenAnswer: stripMarkdownForSpeech(answer).slice(0, 420),
        stageTitle: activeStage?.title || domainAnalysis.topic,
        interrupted: Boolean(interrupted),
        executionAudit: {
            executedMode: activeMode,
            skippedModes: ALL_MODE_LIST.filter(m => m !== activeMode),
            llmCalls: 1,
            ttftMs: res.ttftMs ?? totalLatencyMs,
            totalLatencyMs,
            tier: res.tier
        }
    };
}

module.exports = {
    ALLOWED_MODES,
    ALL_MODE_LIST,
    normalizeMode,
    deriveDomainProfileFlags,
    executeIsolatedModePipeline,
    executeChatGptPipeline,
    executeLiveTeacherPipeline,
    executePracticePipeline,
    executeModeScopedFollowUp,
    cleanJsonParse,
    sanitizeMermaid
};
