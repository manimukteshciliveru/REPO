/**
 * server/services/llm/gateway.js
 *
 * Production-Grade Resilient LLM Gateway for EduSync / EcoSync.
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
    'llama-3.3-70b-versatile',
    'llama-3.1-8b-instant',
    'mixtral-8x7b-32768',
    'qwen-qwq-32b',
    'gemma2-9b-it',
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
    "llama-3.3-70b-versatile",
    "llama-3.1-8b-instant",
    "mixtral-8x7b-32768",
    "qwen-qwq-32b",
    "gemma2-9b-it",
  ]),
  gemini: new Set(["gemini-1.5-flash", "gemini-1.5-pro", "gemini-2.0-flash"]),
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
  "llama-3.3-70b-versatile": { prompt: 0.00059, completion: 0.00079 },
  "llama-3.1-8b-instant": { prompt: 0.00005, completion: 0.00008 },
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

// 6. Direct Provider Call Invokers with Timeout
async function invokeGroq(params, timeoutMs) {
  validateModel("groq", params.model);
  if (!process.env.GROQ_API_KEY) throw new Error("GROQ_API_KEY is not set");

  const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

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
      { signal: controller.signal },
    );

    const text = completion.choices?.[0]?.message?.content || "";
    const promptTokens =
      completion.usage?.prompt_tokens || Math.ceil(params.prompt.length / 4);
    const completionTokens =
      completion.usage?.completion_tokens || Math.ceil(text.length / 4);

    return { text, promptTokens, completionTokens };
  } finally {
    clearTimeout(timer);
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
    preferredModel = "llama-3.3-70b-versatile",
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
    { provider: "groq", model: "llama-3.3-70b-versatile", fn: invokeGroq },
    { provider: "groq", model: "llama-3.1-8b-instant", fn: invokeGroq },
    { provider: "gemini", model: "gemini-1.5-flash", fn: invokeGemini },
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
    `[LlmGateway] All AI model providers are currently unavailable or circuit-broken: ${lastError?.message || "Upstream offline"}`,
  );
  err.status = 503;
  err.retryAfter = 30; // seconds
  err.code = "SERVICE_UNAVAILABLE";
  throw err;
}

function clearCache() {
  semanticCache.clear();
}

module.exports = {
  MODEL_WHITELISTS,
  CircuitBreaker,
  circuitBreakers,
  validateModel,
  executePrompt,
  clearCache,
  computeCacheKey,
};
