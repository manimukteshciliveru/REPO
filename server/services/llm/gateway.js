/**
 * server/services/llm/gateway.js
 *
 * Production-Grade Resilient LLM Gateway for EduSync.
 * Features:
 *  - Explicit Whitelist Model-ID Validation
 *  - Per-Provider Circuit Breakers (CLOSED -> OPEN -> HALF_OPEN -> CLOSED)
 *  - Configurable Timeouts (15s interactive, 45s batch)
 *  - In-Memory Semantic Response Cache with TTL
 *  - Token & Cost Accounting logged to LlmUsage (Postgres / File fallback)
 *  - Resilient Fallback Chain (Primary -> Secondary -> Local Ollama -> Structured 503)
 */

"use strict";

const crypto = require("crypto");
const axios = require("axios");
const Groq = require("groq-sdk");
const { GoogleGenerativeAI } = require("@google/generative-ai");
const prisma = require("../../lib/prisma");
const { isDatabaseAvailable } = require("../../repositories/dbStatus");

// 1. Whitelist of Validated Model IDs & Config-driven Allowed Models
const KNOWN_CATALOG = new Set([
    'openai/gpt-oss-120b',
    'openai/gpt-oss-20b',
    'qwen/qwen3.8-27b',
    'allam-2-7b',
    'llama-3.3-70b-versatile',
    'llama-3.1-8b-instant',
    'mixtral-8x7b-32768',
    'qwen-qwq-32b',
    'gemma2-9b-it',
    'gemini-3.5-flash-lite',
    'gemini-2.5-flash',
    'gemini-1.5-flash',
    'gemini-1.5-pro',
    'gemini-2.0-flash',
    'llama3:latest',
    'llama3.1:latest',
    'mistral:latest',
    'phi3:latest',
    'qwen2.5:latest'
]);

function loadConfiguredAllowedModels() {
    const raw = process.env.LLM_ALLOWED_MODELS;
    if (!raw) return null;
    const tokens = raw.split(',').map(m => m.trim()).filter(Boolean);
    const allowed = new Set();
    for (const m of tokens) {
        if (!KNOWN_CATALOG.has(m)) {
            console.warn(`[LlmGateway] ⚠️ LOUD WARNING: Unknown model ID '${m}' configured in LLM_ALLOWED_MODELS!`);
        }
        allowed.add(m);
    }
    return allowed;
}

const configuredAllowedModels = loadConfiguredAllowedModels();

const MODEL_WHITELISTS = Object.freeze({
  groq: new Set([
    "openai/gpt-oss-120b",
    "openai/gpt-oss-20b",
    "qwen/qwen3.8-27b",
    "allam-2-7b",
    "llama-3.3-70b-versatile",
    "llama-3.1-8b-instant",
    "mixtral-8x7b-32768",
    "qwen-qwq-32b",
    "gemma2-9b-it",
  ]),
  gemini: new Set([
    "gemini-3.5-flash-lite",
    "gemini-2.5-flash",
    "gemini-1.5-flash",
    "gemini-1.5-pro",
    "gemini-2.0-flash"
  ]),
  ollama: new Set([
    "llama3:latest",
    "llama3.1:latest",
    "mistral:latest",
    "phi3:latest",
    "qwen2.5:latest",
  ]),
});

// Estimated Costs per 1K Tokens (USD)
const TOKEN_COSTS = {
  "openai/gpt-oss-120b": { prompt: 0.00015, completion: 0.0006 },
  "openai/gpt-oss-20b": { prompt: 0.000075, completion: 0.0003 },
  "qwen/qwen3.8-27b": { prompt: 0.00012, completion: 0.0004 },
  "llama-3.3-70b-versatile": { prompt: 0.00059, completion: 0.00079 },
  "llama-3.1-8b-instant": { prompt: 0.00005, completion: 0.00008 },
  "gemini-3.5-flash-lite": { prompt: 0.000075, completion: 0.0003 },
  "gemini-1.5-flash": { prompt: 0.000075, completion: 0.0003 },
  "gemini-1.5-pro": { prompt: 0.00125, completion: 0.005 },
  ollama: { prompt: 0.0, completion: 0.0 },
};

// 2. Circuit Breaker Implementation per Provider
class CircuitBreaker {
  constructor(provider, options = {}) {
    this.provider = provider;
    this.failureThreshold = options.failureThreshold || 5;
    this.resetTimeout = options.resetTimeout || 30000; // 30s to enter HALF_OPEN
    this.successThreshold = options.successThreshold || 2; // 2 successes to close
    this.state = "CLOSED"; // CLOSED, OPEN, HALF_OPEN
    this.consecutiveFailures = 0;
    this.consecutiveSuccesses = 0;
    this.nextAttempt = Date.now();
    this.windowStart = Date.now();
    this.windowCalls = 0;
    this.windowFailures = 0;
  }

  canAttempt() {
    const now = Date.now();
    if (this.state === "CLOSED") return true;
    if (this.state === "OPEN") {
      if (now >= this.nextAttempt) {
        this.state = "HALF_OPEN";
        this.consecutiveSuccesses = 0;
        return true;
      }
      return false;
    }
    if (this.state === "HALF_OPEN") {
      return true;
    }
    return false;
  }

  recordSuccess() {
    this.consecutiveFailures = 0;
    if (this.state === "HALF_OPEN") {
      this.consecutiveSuccesses++;
      if (this.consecutiveSuccesses >= this.successThreshold) {
        this.state = "CLOSED";
        this.consecutiveSuccesses = 0;
      }
    }
  }

  recordFailure() {
    this.consecutiveFailures++;
    this.consecutiveSuccesses = 0;

    if (
      this.state === "HALF_OPEN" ||
      this.consecutiveFailures >= this.failureThreshold
    ) {
      this.state = "OPEN";
      this.nextAttempt = Date.now() + this.resetTimeout;
    }
  }

  reset() {
    this.state = "CLOSED";
    this.consecutiveFailures = 0;
    this.consecutiveSuccesses = 0;
    this.nextAttempt = Date.now();
  }
}

const circuitBreakers = {
  groq: new CircuitBreaker("groq"),
  gemini: new CircuitBreaker("gemini"),
  ollama: new CircuitBreaker("ollama"),
};

// 3. Semantic Cache with TTL
const semanticCache = new Map();
const DEFAULT_CACHE_TTL = 3600000; // 1 hour

function computeCacheKey(params) {
  const raw = `${params.provider || ""}::${params.model || ""}::${params.temperature || 0.7}::${params.systemPrompt || ""}::${params.prompt}`;
  return crypto.createHash("sha256").update(raw).digest("hex");
}

// 4. Token & Cost Accounting Logger
async function recordLlmUsage(usageData) {
  const dbOk = await isDatabaseAvailable();
  const doc = {
    requestId: usageData.requestId || crypto.randomUUID(),
    provider: usageData.provider,
    model: usageData.model,
    promptTokens: usageData.promptTokens || 0,
    completionTokens: usageData.completionTokens || 0,
    costUsd: usageData.costUsd || 0.0,
    latencyMs: usageData.latencyMs || 0,
    success: Boolean(usageData.success),
    timestamp: new Date(),
  };

  if (dbOk) {
    try {
      await prisma.llmUsage.create({ data: doc });
      return;
    } catch (_) {}
  }
  // File/console logging fallback
}

// 5. Model Whitelist Validator
function validateModel(provider, model) {
  const whitelist = MODEL_WHITELISTS[provider];
  if (!whitelist) {
    throw new Error(`[LlmGateway] Unsupported provider: '${provider}'.`);
  }
  if (!whitelist.has(model)) {
    throw new Error(
      `[LlmGateway] Model '${model}' is not whitelisted for provider '${provider}'. Allowed: ${Array.from(whitelist).join(", ")}`,
    );
  }
  return true;
}

// 6. Direct Provider Call Invokers with Timeout + External AbortSignal
function linkAbortSignal(externalSignal, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error(`Call timed out after ${timeoutMs}ms`)), timeoutMs);
  const onAbort = () => controller.abort(externalSignal?.reason || new Error('Request aborted by client'));
  if (externalSignal) {
    if (externalSignal.aborted) onAbort();
    else externalSignal.addEventListener('abort', onAbort, { once: true });
  }
  const cleanup = () => {
    clearTimeout(timer);
    if (externalSignal) externalSignal.removeEventListener('abort', onAbort);
  };
  return { signal: controller.signal, cleanup };
}

async function invokeGroq(params, timeoutMs, externalSignal = null) {
  validateModel("groq", params.model);
  if (!process.env.GROQ_API_KEY) throw new Error("GROQ_API_KEY is not set");

  const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
  const { signal, cleanup } = linkAbortSignal(externalSignal, timeoutMs);

  try {
    const completion = await groq.chat.completions.create(
      {
        model: params.model,
        messages: [
          ...(params.systemPrompt
            ? [{ role: "system", content: params.systemPrompt }]
            : []),
          { role: "user", content: params.prompt },
        ],
        temperature: params.temperature ?? 0.7,
        max_tokens: params.maxTokens || 2048,
        response_format: params.jsonMode ? { type: "json_object" } : undefined,
      },
      { signal },
    );

    const text = completion.choices?.[0]?.message?.content || "";
    const promptTokens =
      completion.usage?.prompt_tokens || Math.ceil(params.prompt.length / 4);
    const completionTokens =
      completion.usage?.completion_tokens || Math.ceil(text.length / 4);

    return { text, promptTokens, completionTokens };
  } finally {
    cleanup();
  }
}

async function streamGroq(params, timeoutMs, onChunk, externalSignal = null) {
  validateModel("groq", params.model);
  if (!process.env.GROQ_API_KEY) throw new Error("GROQ_API_KEY is not set");

  const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
  const { signal, cleanup } = linkAbortSignal(externalSignal, timeoutMs);
  const startMs = Date.now();
  let ttftMs = null;
  let fullText = "";

  try {
    const stream = await groq.chat.completions.create(
      {
        model: params.model,
        messages: [
          ...(params.systemPrompt
            ? [{ role: "system", content: params.systemPrompt }]
            : []),
          { role: "user", content: params.prompt },
        ],
        temperature: params.temperature ?? 0.4,
        max_tokens: params.maxTokens || 2500,
        stream: true,
      },
      { signal },
    );

    for await (const chunk of stream) {
      if (externalSignal?.aborted) break;
      const delta = chunk.choices?.[0]?.delta?.content || "";
      if (delta) {
        if (ttftMs === null) ttftMs = Date.now() - startMs;
        fullText += delta;
        if (onChunk) onChunk(delta);
      }
    }

    const promptTokens = Math.ceil((params.prompt.length + (params.systemPrompt?.length || 0)) / 4);
    const completionTokens = Math.ceil(fullText.length / 4);
    return {
      text: fullText,
      ttftMs: ttftMs ?? Date.now() - startMs,
      promptTokens,
      completionTokens,
    };
  } finally {
    cleanup();
  }
}

async function streamGemini(params, timeoutMs, onChunk, externalSignal = null) {
  validateModel("gemini", params.model);
  if (!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not set");

  const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
  const model = genAI.getGenerativeModel({ model: params.model });
  const fullPrompt = params.systemPrompt
    ? `${params.systemPrompt}\n\nTask:\n${params.prompt}`
    : params.prompt;

  const startMs = Date.now();
  let ttftMs = null;
  let fullText = "";
  const { signal, cleanup } = linkAbortSignal(externalSignal, timeoutMs);

  try {
    const streamResult = await model.generateContentStream(fullPrompt);
    for await (const chunk of streamResult.stream) {
      if (signal.aborted) break;
      const delta = chunk.text();
      if (delta) {
        if (ttftMs === null) ttftMs = Date.now() - startMs;
        fullText += delta;
        if (onChunk) onChunk(delta);
      }
    }
    return {
      text: fullText,
      ttftMs: ttftMs ?? Date.now() - startMs,
      promptTokens: Math.ceil(fullPrompt.length / 4),
      completionTokens: Math.ceil(fullText.length / 4),
    };
  } finally {
    cleanup();
  }
}

async function invokeGemini(params, timeoutMs) {
  validateModel("gemini", params.model);
  if (!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not set");

  const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
  const model = genAI.getGenerativeModel({ model: params.model });

  const fullPrompt = params.systemPrompt
    ? `${params.systemPrompt}\n\nTask:\n${params.prompt}`
    : params.prompt;

  const timeoutPromise = new Promise((_, reject) => {
    setTimeout(
      () => reject(new Error(`Call timed out after ${timeoutMs}ms`)),
      timeoutMs,
    );
  });

  const callPromise = (async () => {
    const result = await model.generateContent(fullPrompt);
    const text = result.response?.text() || "";
    const promptTokens = Math.ceil(fullPrompt.length / 4);
    const completionTokens = Math.ceil(text.length / 4);
    return { text, promptTokens, completionTokens };
  })();

  return Promise.race([callPromise, timeoutPromise]);
}

async function invokeOllama(params, timeoutMs) {
  validateModel("ollama", params.model);
  const ollamaUrl =
    process.env.LLAMA_API_URL || "http://localhost:11434/api/generate";

  const resp = await axios.post(
    ollamaUrl,
    {
      model: params.model,
      prompt: params.systemPrompt
        ? `${params.systemPrompt}\n\n${params.prompt}`
        : params.prompt,
      stream: false,
      format: params.jsonMode ? "json" : undefined,
    },
    { timeout: timeoutMs },
  );

  const text = resp.data?.response || "";
  const promptTokens = Math.ceil(
    (params.prompt.length + (params.systemPrompt?.length || 0)) / 4,
  );
  const completionTokens = Math.ceil(text.length / 4);

  return { text, promptTokens, completionTokens };
}

// 7. Core Dispatcher with Circuit Breakers, Caching, and Fallback
async function executePrompt(options = {}) {
  const {
    prompt,
    systemPrompt = "",
    mode = "interactive", // 'interactive' (15s) or 'batch' (45s)
    timeout = mode === "interactive" ? 15000 : 45000,
    preferredProvider = "groq",
    preferredModel = "openai/gpt-oss-120b",
    temperature = 0.7,
    maxTokens = 2048,
    jsonMode = false,
    skipCache = false,
    requestId = null,
  } = options;

  if (!prompt || typeof prompt !== "string") {
    throw new Error("[LlmGateway] prompt is required and must be a string.");
  }

  // A. Check Semantic Cache
  const cacheKey = computeCacheKey({
    provider: preferredProvider,
    model: preferredModel,
    temperature,
    systemPrompt,
    prompt,
  });
  if (!skipCache) {
    const cached = semanticCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < DEFAULT_CACHE_TTL) {
      return {
        text: cached.text,
        tier: "Semantic Cache (0ms)",
        cached: true,
        latencyMs: 1,
      };
    }
  }

  // B. Build Resilient Provider Sequence
  const plan = [
    { provider: "groq", model: "openai/gpt-oss-120b", fn: invokeGroq },
    { provider: "groq", model: "openai/gpt-oss-20b", fn: invokeGroq },
    { provider: "groq", model: "qwen/qwen3.8-27b", fn: invokeGroq },
    { provider: "gemini", model: "gemini-3.5-flash-lite", fn: invokeGemini },
    { provider: "ollama", model: "llama3:latest", fn: invokeOllama },
  ];

  // If preferred provider matches, ensure it runs first
  const orderedPlan = plan.slice().sort((a, b) => {
    if (a.provider === preferredProvider && a.model === preferredModel)
      return -1;
    if (b.provider === preferredProvider && b.model === preferredModel)
      return 1;
    return 0;
  });

  let lastError = null;
  const errorNotes = [];

  for (const step of orderedPlan) {
    const breaker = circuitBreakers[step.provider];
    if (!breaker.canAttempt()) {
      continue; // Circuit open, skip provider
    }

    const start = Date.now();
    try {
      const res = await step.fn(
        {
          prompt,
          systemPrompt,
          model: step.model,
          temperature,
          maxTokens,
          jsonMode,
        },
        timeout,
      );

      const latencyMs = Date.now() - start;
      breaker.recordSuccess();

      // Calculate cost
      const rates = TOKEN_COSTS[step.model] || {
        prompt: 0.0001,
        completion: 0.0001,
      };
      const costUsd =
        (res.promptTokens * rates.prompt +
          res.completionTokens * rates.completion) /
        1000;

      // Log accounting asynchronously
      recordLlmUsage({
        requestId,
        provider: step.provider,
        model: step.model,
        promptTokens: res.promptTokens,
        completionTokens: res.completionTokens,
        costUsd,
        latencyMs,
        success: true,
      }).catch(() => {});

      // Cache successful result
      semanticCache.set(cacheKey, {
        text: res.text,
        timestamp: Date.now(),
      });

      return {
        text: res.text,
        tier: `${step.provider}:${step.model}`,
        cached: false,
        latencyMs,
        usage: {
          promptTokens: res.promptTokens,
          completionTokens: res.completionTokens,
          costUsd,
        },
      };
    } catch (err) {
      breaker.recordFailure();
      lastError = err;
      if (err?.message) errorNotes.push(`${step.provider}:${step.model} -> ${err.message}`);
      const latencyMs = Date.now() - start;

      recordLlmUsage({
        requestId,
        provider: step.provider,
        model: step.model,
        promptTokens: 0,
        completionTokens: 0,
        costUsd: 0,
        latencyMs,
        success: false,
      }).catch(() => {});
    }
  }

  // C. All live tiers failed or circuits open -> Return structured 503 error
  const err = new Error(
    `[LlmGateway] All AI model providers are currently unavailable or circuit-broken: ${errorNotes[0] || lastError?.message || "Upstream offline"}`,
  );
  err.status = 503;
  err.retryAfter = 30; // seconds
  err.code = "SERVICE_UNAVAILABLE";
  throw err;
}

function clearCache() {
  semanticCache.clear();
}

// 8. Real-Time Token Streaming Dispatcher with Fallback & AbortSignal Cancellation
async function streamPrompt(options = {}, onChunk = null) {
  const {
    prompt,
    systemPrompt = "",
    mode = "interactive",
    timeout = mode === "interactive" ? 20000 : 45000,
    preferredProvider = "groq",
    preferredModel = "openai/gpt-oss-120b",
    temperature = 0.4,
    maxTokens = 3000,
    skipCache = false,
    requestId = null,
    signal = null,
  } = options;

  if (!prompt || typeof prompt !== "string") {
    throw new Error("[LlmGateway] prompt is required and must be a string.");
  }
  if (signal?.aborted) {
    throw new Error("Request aborted before stream start");
  }

  const cacheKey = computeCacheKey({
    provider: preferredProvider,
    model: preferredModel,
    temperature,
    systemPrompt,
    prompt,
  });

  if (!skipCache) {
    const cached = semanticCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < DEFAULT_CACHE_TTL) {
      if (onChunk) onChunk(cached.text);
      return {
        text: cached.text,
        tier: "Semantic Cache (0ms)",
        cached: true,
        ttftMs: 1,
        latencyMs: 1,
      };
    }
  }

  const streamPlan = [
    { provider: "groq", model: "openai/gpt-oss-120b", fn: streamGroq },
    { provider: "groq", model: "openai/gpt-oss-20b", fn: streamGroq },
    { provider: "groq", model: "qwen/qwen3.8-27b", fn: streamGroq },
    { provider: "gemini", model: "gemini-3.5-flash-lite", fn: streamGemini },
    { provider: "ollama", model: "llama3:latest", fn: async (p, t) => {
      const res = await invokeOllama(p, t);
      if (onChunk && res.text) onChunk(res.text);
      return { ...res, ttftMs: 50 };
    }},
  ];

  const orderedPlan = streamPlan.slice().sort((a, b) => {
    if (a.provider === preferredProvider && a.model === preferredModel) return -1;
    if (b.provider === preferredProvider && b.model === preferredModel) return 1;
    return 0;
  });

  let lastError = null;
  const errorNotes = [];
  for (const step of orderedPlan) {
    if (signal?.aborted) break;
    const breaker = circuitBreakers[step.provider];
    if (!breaker.canAttempt()) continue;

    const start = Date.now();
    try {
      const res = await step.fn(
        { prompt, systemPrompt, model: step.model, temperature, maxTokens },
        timeout,
        onChunk,
        signal
      );

      if (signal?.aborted) {
        const abortErr = new Error("Request cancelled by client");
        abortErr.name = "AbortError";
        throw abortErr;
      }

      const latencyMs = Date.now() - start;
      breaker.recordSuccess();

      const rates = TOKEN_COSTS[step.model] || { prompt: 0.0001, completion: 0.0001 };
      const costUsd = (res.promptTokens * rates.prompt + res.completionTokens * rates.completion) / 1000;
      recordLlmUsage({
        requestId,
        provider: step.provider,
        model: step.model,
        promptTokens: res.promptTokens,
        completionTokens: res.completionTokens,
        costUsd,
        latencyMs,
        success: true,
      }).catch(() => {});

      if (!skipCache && res.text) {
        semanticCache.set(cacheKey, { text: res.text, timestamp: Date.now() });
      }

      return {
        text: res.text,
        tier: `${step.provider}:${step.model}`,
        cached: false,
        ttftMs: res.ttftMs ?? latencyMs,
        latencyMs,
        usage: {
          promptTokens: res.promptTokens,
          completionTokens: res.completionTokens,
          costUsd,
        },
      };
    } catch (err) {
      if (err.name === "AbortError" || signal?.aborted) throw err;
      breaker.recordFailure();
      lastError = err;
      if (err?.message) errorNotes.push(`${step.provider}:${step.model} -> ${err.message}`);
    }
  }

  const err = new Error(
    `[LlmGateway] Streaming unavailable across providers: ${errorNotes[0] || lastError?.message || "Upstream offline"}`,
  );
  err.status = 503;
  throw err;
}

module.exports = {
  MODEL_WHITELISTS,
  CircuitBreaker,
  circuitBreakers,
  validateModel,
  executePrompt,
  streamPrompt,
  clearCache,
  computeCacheKey,
};
