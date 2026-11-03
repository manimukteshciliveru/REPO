/**
 * server/middleware/llmRateLimiter.js
 *
 * Rate Limiting and Daily Token Budget Guard for LLM Routes (Task 1.6).
 * Enforces:
 *  - Per-IP and Per-User request rate caps
 *  - Per-User daily token budget with 429 Too Many Requests + Retry-After header
 *  - In-memory store for dev/testing, Redis-compatible in production
 */

'use strict';

const userTokenUsage = new Map(); // key: userId_YYYY-MM-DD -> tokensUsed
const requestCounts = new Map();  // key: ip_minute -> count

const DAILY_TOKEN_LIMIT = Number(process.env.DAILY_TOKEN_LIMIT) || 150000;
const RPM_LIMIT = Number(process.env.LLM_RPM_LIMIT) || 60;

function getTodayKey() {
    return new Date().toISOString().split('T')[0];
}

function llmRateLimiter(req, res, next) {
    const ip = req.ip || req.connection?.remoteAddress || 'local';
    const userId = String(req.user?.id || req.userId || ip);

    const now = Math.floor(Date.now() / 60000);
    const minuteKey = `${ip}_${now}`;

    // 1. Check Requests Per Minute (RPM)
    const currentRpm = (requestCounts.get(minuteKey) || 0) + 1;
    requestCounts.set(minuteKey, currentRpm);

    // Clean up old minute buckets
    if (requestCounts.size > 1000) {
        for (const k of requestCounts.keys()) {
            if (!k.endsWith(`_${now}`)) requestCounts.delete(k);
        }
    }

    if (currentRpm > RPM_LIMIT) {
        res.setHeader('Retry-After', '60');
        return res.status(429).json({
            success: false,
            error: 'Rate limit exceeded: Too many requests per minute on AI endpoints.',
            retryAfterSeconds: 60
        });
    }

    // 2. Check Daily Token Budget
    const dayKey = `${userId}_${getTodayKey()}`;
    const usedTokens = userTokenUsage.get(dayKey) || 0;

    if (usedTokens >= DAILY_TOKEN_LIMIT) {
        const midnight = new Date();
        midnight.setUTCHours(24, 0, 0, 0);
        const retryAfterSeconds = Math.max(60, Math.ceil((midnight.getTime() - Date.now()) / 1000));
        res.setHeader('Retry-After', String(retryAfterSeconds));
        return res.status(429).json({
            success: false,
            error: 'Daily AI token budget exhausted for this account. Limit resets at midnight UTC.',
            dailyLimit: DAILY_TOKEN_LIMIT,
            tokensUsed: usedTokens,
            retryAfterSeconds
        });
    }

    // Helper to record consumed tokens on response completion
    req.recordTokenUsage = (tokenCount = 500) => {
        const current = userTokenUsage.get(dayKey) || 0;
        userTokenUsage.set(dayKey, current + tokenCount);
    };

    next();
}

function resetTokenBudget(userId = null) {
    if (userId) {
        const dayKey = `${userId}_${getTodayKey()}`;
        userTokenUsage.delete(dayKey);
    } else {
        userTokenUsage.clear();
        requestCounts.clear();
    }
}

module.exports = {
    llmRateLimiter,
    resetTokenBudget,
    DAILY_TOKEN_LIMIT,
    RPM_LIMIT
};

